package app

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path"
	"strings"
	"time"

	ical "github.com/emersion/go-ical"
	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase/core"
)

const (
	calDAVRequestTimeout   = 30 * time.Second
	maxCalDAVDiscoverXML   = 4 << 20
	maxCalDAVSources       = 50
	calDAVEncryptionKeyEnv = "TASKBOARD_CALDAV_ENCRYPTION_KEY"
)

func EnsureCalDAVAccounts(app core.App) error {
	c, err := app.FindCollectionByNameOrId("caldav_accounts")
	if err != nil {
		c = core.NewBaseCollection("caldav_accounts")
	}
	for _, field := range []core.Field{
		&core.TextField{Name: "owner", Required: true},
		&core.TextField{Name: "name", Required: true},
		&core.TextField{Name: "url", Required: true},
		&core.TextField{Name: "username"},
		&core.TextField{Name: "password_enc"},
	} {
		if c.Fields.GetByName(field.GetName()) == nil {
			c.Fields.Add(field)
		}
	}
	ownerRule := "@request.auth.id = owner"
	c.ListRule = &ownerRule
	c.ViewRule = &ownerRule
	c.CreateRule = &ownerRule
	c.UpdateRule = &ownerRule
	c.DeleteRule = &ownerRule
	return app.Save(c)
}

func calDAVEncryptionKey() ([]byte, error) {
	raw := strings.TrimSpace(os.Getenv(calDAVEncryptionKeyEnv))
	if raw == "" {
		return nil, fmt.Errorf("%s environment variable is required to save CalDAV passwords", calDAVEncryptionKeyEnv)
	}
	sum := sha256.Sum256([]byte(raw))
	return sum[:], nil
}

func encryptCalDAVPassword(plaintext string) (string, error) {
	if plaintext == "" {
		return "", nil
	}
	key, err := calDAVEncryptionKey()
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return base64.StdEncoding.EncodeToString(sealed), nil
}

func decryptCalDAVPassword(encoded string) (string, error) {
	if encoded == "" {
		return "", nil
	}
	key, err := calDAVEncryptionKey()
	if err != nil {
		return "", err
	}
	raw, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", errors.New("could not decode stored CalDAV password")
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("stored CalDAV password is corrupted")
	}
	nonce, ciphertext := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", errors.New("could not decrypt stored CalDAV password (check TASKBOARD_CALDAV_ENCRYPTION_KEY)")
	}
	return string(plaintext), nil
}

type calDAVAccountSummary struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	URL         string `json:"url"`
	Username    string `json:"username"`
	HasPassword bool   `json:"hasPassword"`
}

type calDAVAccountCreateRequest struct {
	Name     string `json:"name"`
	URL      string `json:"url"`
	Username string `json:"username"`
	Password string `json:"password"`
}

func listCalDAVAccounts(event *core.RequestEvent) error {
	if event.Auth == nil {
		return event.UnauthorizedError("authentication required", nil)
	}
	if err := EnsureCalDAVAccounts(event.App); err != nil {
		return event.InternalServerError("could not load CalDAV accounts", err)
	}
	records, err := event.App.FindRecordsByFilter("caldav_accounts", "owner = {:owner}", "name", 100, 0, dbx.Params{"owner": event.Auth.Id})
	if err != nil {
		return event.InternalServerError("could not list CalDAV accounts", err)
	}
	accounts := make([]calDAVAccountSummary, 0, len(records))
	for _, rec := range records {
		accounts = append(accounts, calDAVAccountSummary{
			ID:          rec.Id,
			Name:        rec.GetString("name"),
			URL:         rec.GetString("url"),
			Username:    rec.GetString("username"),
			HasPassword: rec.GetString("password_enc") != "",
		})
	}
	_, keyErr := calDAVEncryptionKey()
	return event.JSON(http.StatusOK, map[string]any{
		"accounts":             accounts,
		"encryptionConfigured": keyErr == nil,
	})
}

func createCalDAVAccount(event *core.RequestEvent) error {
	if event.Auth == nil {
		return event.UnauthorizedError("authentication required", nil)
	}
	var input calDAVAccountCreateRequest
	if err := json.NewDecoder(http.MaxBytesReader(event.Response, event.Request.Body, 16<<10)).Decode(&input); err != nil {
		return event.BadRequestError("invalid account request", err)
	}
	rec, err := saveCalDAVAccountRecord(event.App, event.Auth.Id, input.Name, input.URL, input.Username, input.Password)
	if err != nil {
		return event.BadRequestError(err.Error(), nil)
	}
	return event.JSON(http.StatusOK, calDAVAccountSummary{
		ID:          rec.Id,
		Name:        rec.GetString("name"),
		URL:         rec.GetString("url"),
		Username:    rec.GetString("username"),
		HasPassword: rec.GetString("password_enc") != "",
	})
}

func deleteCalDAVAccount(event *core.RequestEvent) error {
	if event.Auth == nil {
		return event.UnauthorizedError("authentication required", nil)
	}
	if err := EnsureCalDAVAccounts(event.App); err != nil {
		return event.InternalServerError("could not load CalDAV accounts", err)
	}
	id := strings.TrimSpace(event.Request.PathValue("id"))
	rec, err := event.App.FindRecordById("caldav_accounts", id)
	if err != nil || rec.GetString("owner") != event.Auth.Id {
		return event.NotFoundError("CalDAV account not found", nil)
	}
	if err := event.App.Delete(rec); err != nil {
		return event.InternalServerError("could not delete CalDAV account", err)
	}
	return event.JSON(http.StatusOK, map[string]bool{"deleted": true})
}

func saveCalDAVAccountRecord(app core.App, userID, name, rawURL, username, password string) (*core.Record, error) {
	parsed, err := parseCalDAVURL(rawURL)
	if err != nil {
		return nil, err
	}
	encPassword, err := encryptCalDAVPassword(password)
	if err != nil {
		return nil, err
	}
	if err := EnsureCalDAVAccounts(app); err != nil {
		return nil, errors.New("could not load CalDAV accounts collection")
	}
	collection, err := app.FindCollectionByNameOrId("caldav_accounts")
	if err != nil {
		return nil, errors.New("could not load CalDAV accounts collection")
	}
	displayName := strings.TrimSpace(name)
	if displayName == "" {
		displayName = parsed.Host
	}
	rec := core.NewRecord(collection)
	rec.Set("owner", userID)
	rec.Set("name", displayName)
	rec.Set("url", parsed.String())
	rec.Set("username", strings.TrimSpace(username))
	rec.Set("password_enc", encPassword)
	if err := app.Save(rec); err != nil {
		return nil, errors.New("could not save CalDAV account")
	}
	return rec, nil
}

func loadCalDAVAccountCredentials(app core.App, userID, accountID string) (rawURL, username, password string, err error) {
	if err := EnsureCalDAVAccounts(app); err != nil {
		return "", "", "", errors.New("could not load CalDAV accounts")
	}
	rec, err := app.FindRecordById("caldav_accounts", strings.TrimSpace(accountID))
	if err != nil || rec.GetString("owner") != userID {
		return "", "", "", errors.New("saved CalDAV account not found")
	}
	password, err = decryptCalDAVPassword(rec.GetString("password_enc"))
	if err != nil {
		return "", "", "", err
	}
	return rec.GetString("url"), rec.GetString("username"), password, nil
}

type calDAVDiscoverRequest struct {
	AccountID   string `json:"accountId,omitempty"`
	URL         string `json:"url"`
	Username    string `json:"username"`
	Password    string `json:"password"`
	SaveAccount bool   `json:"saveAccount,omitempty"`
	AccountName string `json:"accountName,omitempty"`
}

type calDAVDiscoveredCalendar struct {
	URL            string `json:"url"`
	Name           string `json:"name"`
	Color          string `json:"color,omitempty"`
	SupportsEvents bool   `json:"supportsEvents"`
	SupportsTodos  bool   `json:"supportsTodos"`
}

type calDAVDiscoverResponse struct {
	AccountID string                     `json:"accountId,omitempty"`
	Calendars []calDAVDiscoveredCalendar `json:"calendars"`
}

type calDAVImportRequest struct {
	AccountID string                    `json:"accountId,omitempty"`
	Username  string                    `json:"username"`
	Password  string                    `json:"password"`
	Sources   []calDAVImportSourceInput `json:"sources"`
}

type calDAVImportSourceInput struct {
	URL    string                  `json:"url"`
	Name   string                  `json:"name,omitempty"`
	Events *calDAVImportTargetSpec `json:"events,omitempty"`
	Todos  *calDAVImportTargetSpec `json:"todos,omitempty"`
}

type calDAVImportTargetSpec struct {
	TargetID   string `json:"targetId,omitempty"`
	CreateName string `json:"createName,omitempty"`
	Color      string `json:"color,omitempty"`
}

type calDAVImportSourceResult struct {
	URL            string `json:"url"`
	Name           string `json:"name"`
	CalendarID     string `json:"calendarId,omitempty"`
	ListID         string `json:"listId,omitempty"`
	EventsImported int    `json:"eventsImported"`
	TodosImported  int    `json:"todosImported"`
	Error          string `json:"error,omitempty"`
}

type calDAVImportResponse struct {
	Results     []calDAVImportSourceResult `json:"results"`
	TotalEvents int                        `json:"totalEvents"`
	TotalTodos  int                        `json:"totalTodos"`
}

func discoverCalDAV(event *core.RequestEvent) error {
	if event.Auth == nil {
		return event.UnauthorizedError("authentication required", nil)
	}
	var input calDAVDiscoverRequest
	if err := json.NewDecoder(http.MaxBytesReader(event.Response, event.Request.Body, 16<<10)).Decode(&input); err != nil {
		return event.BadRequestError("invalid discovery request", err)
	}
	rawURL, username, password := input.URL, input.Username, input.Password
	accountID := strings.TrimSpace(input.AccountID)
	if accountID != "" {
		var err error
		rawURL, username, password, err = loadCalDAVAccountCredentials(event.App, event.Auth.Id, accountID)
		if err != nil {
			return event.BadRequestError(err.Error(), nil)
		}
	}
	parsed, err := parseCalDAVURL(rawURL)
	if err != nil {
		return event.BadRequestError(err.Error(), nil)
	}
	client := newCalDAVHTTPClient(parsed, username, password)
	calendars, err := discoverCalDAVCalendars(event.Request.Context(), client, parsed, username, password)
	if err != nil {
		return event.BadRequestError(err.Error(), nil)
	}
	if len(calendars) == 0 {
		return event.BadRequestError("no CalDAV calendars found at that URL", nil)
	}
	if accountID == "" && input.SaveAccount {
		rec, err := saveCalDAVAccountRecord(event.App, event.Auth.Id, input.AccountName, parsed.String(), username, password)
		if err != nil {
			return event.BadRequestError(err.Error(), nil)
		}
		accountID = rec.Id
	}
	return event.JSON(http.StatusOK, calDAVDiscoverResponse{AccountID: accountID, Calendars: calendars})
}

func importCalDAV(event *core.RequestEvent) error {
	if event.Auth == nil {
		return event.UnauthorizedError("authentication required", nil)
	}
	var input calDAVImportRequest
	if err := json.NewDecoder(http.MaxBytesReader(event.Response, event.Request.Body, 256<<10)).Decode(&input); err != nil {
		return event.BadRequestError("invalid import request", err)
	}
	if len(input.Sources) == 0 {
		return event.BadRequestError("select at least one calendar to import", nil)
	}
	if len(input.Sources) > maxCalDAVSources {
		return event.BadRequestError(fmt.Sprintf("too many calendars selected (max %d)", maxCalDAVSources), nil)
	}

	username, password := input.Username, input.Password
	if strings.TrimSpace(input.AccountID) != "" {
		var err error
		_, username, password, err = loadCalDAVAccountCredentials(event.App, event.Auth.Id, input.AccountID)
		if err != nil {
			return event.BadRequestError(err.Error(), nil)
		}
	}

	results := make([]calDAVImportSourceResult, 0, len(input.Sources))
	totalEvents := 0
	totalTodos := 0

	for _, source := range input.Sources {
		res := calDAVImportSourceResult{
			URL:  strings.TrimSpace(source.URL),
			Name: strings.TrimSpace(source.Name),
		}
		parsed, err := parseCalDAVURL(source.URL)
		if err != nil {
			res.Error = err.Error()
			results = append(results, res)
			continue
		}
		if res.Name == "" {
			res.Name = fallbackCalendarName(parsed)
		}
		if source.Events == nil && source.Todos == nil {
			res.Error = "no event or task target selected"
			results = append(results, res)
			continue
		}

		client := newCalDAVHTTPClient(parsed, username, password)

		if source.Events != nil {
			calID, err := resolveOrCreateContainer(event.App, event.Auth.Id, "calendars", source.Events, res.Name)
			if err != nil {
				res.Error = err.Error()
				results = append(results, res)
				continue
			}
			res.CalendarID = calID
			count, err := fetchAndImportCalDAVComponent(event.Request.Context(), client, event.App, event.Auth.Id, parsed, username, password, ical.CompEvent, calID)
			if err != nil {
				res.Error = err.Error()
				results = append(results, res)
				continue
			}
			res.EventsImported = count
			totalEvents += count
		}

		if source.Todos != nil {
			listID, err := resolveOrCreateContainer(event.App, event.Auth.Id, "lists", source.Todos, res.Name)
			if err != nil {
				res.Error = err.Error()
				results = append(results, res)
				continue
			}
			res.ListID = listID
			count, err := fetchAndImportCalDAVComponent(event.Request.Context(), client, event.App, event.Auth.Id, parsed, username, password, ical.CompToDo, listID)
			if err != nil {
				res.Error = err.Error()
				results = append(results, res)
				continue
			}
			res.TodosImported = count
			totalTodos += count
		}

		results = append(results, res)
	}

	return event.JSON(http.StatusOK, calDAVImportResponse{
		Results:     results,
		TotalEvents: totalEvents,
		TotalTodos:  totalTodos,
	})
}

var allowPrivateCalDAVHosts bool

func isBlockedCalDAVIP(ip net.IP) bool {
	if ip == nil {
		return true
	}
	if ip4 := ip.To4(); ip4 != nil {
		// Block CGNAT 100.64.0.0/10 in addition to standard private/loopback/link-local ranges.
		if ip4[0] == 100 && ip4[1] >= 64 && ip4[1] <= 127 {
			return true
		}
	}
	return ip.IsLoopback() ||
		ip.IsPrivate() ||
		ip.IsLinkLocalUnicast() ||
		ip.IsLinkLocalMulticast() ||
		ip.IsMulticast() ||
		ip.IsUnspecified()
}

func parseCalDAVURL(raw string) (*url.URL, error) {
	trimmed := strings.TrimSpace(raw)
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.User != nil {
		return nil, errors.New("enter a valid http or https CalDAV URL without embedded credentials")
	}
	if !allowPrivateCalDAVHosts {
		host := parsed.Hostname()
		if ip := net.ParseIP(host); ip != nil && isBlockedCalDAVIP(ip) {
			return nil, errors.New("CalDAV URL must not target a private, loopback, or link-local address")
		}
		if strings.EqualFold(host, "localhost") || strings.HasSuffix(strings.ToLower(host), ".localhost") {
			return nil, errors.New("CalDAV URL must not target a private, loopback, or link-local address")
		}
	}
	return parsed, nil
}

func newCalDAVHTTPClient(origin *url.URL, username, password string) *http.Client {
	dialer := &net.Dialer{Timeout: 10 * time.Second}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.DialContext = func(ctx context.Context, network, addr string) (net.Conn, error) {
		if allowPrivateCalDAVHosts {
			return dialer.DialContext(ctx, network, addr)
		}
		host, port, err := net.SplitHostPort(addr)
		if err != nil {
			return nil, err
		}
		ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
		if err != nil {
			return nil, err
		}
		for _, ipAddr := range ips {
			if isBlockedCalDAVIP(ipAddr.IP) {
				return nil, errors.New("CalDAV URL must not target a private, loopback, or link-local address")
			}
		}
		if len(ips) == 0 {
			return nil, errors.New("failed to resolve CalDAV host")
		}
		return dialer.DialContext(ctx, network, net.JoinHostPort(ips[0].IP.String(), port))
	}
	return &http.Client{
		Timeout:   calDAVRequestTimeout,
		Transport: transport,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return errors.New("too many redirects")
			}
			if req.URL.Scheme != "http" && req.URL.Scheme != "https" {
				return errors.New("unsupported redirect scheme")
			}
			if !allowPrivateCalDAVHosts {
				if ip := net.ParseIP(req.URL.Hostname()); ip != nil && isBlockedCalDAVIP(ip) {
					return errors.New("CalDAV redirect must not target a private, loopback, or link-local address")
				}
			}
			downgraded := strings.EqualFold(origin.Scheme, "https") && !strings.EqualFold(req.URL.Scheme, "https")
			if username != "" && strings.EqualFold(req.URL.Host, origin.Host) && !downgraded {
				req.Header.Set("Authorization", basicAuthHeader(username, password))
			} else {
				req.Header.Del("Authorization")
			}
			return nil
		},
	}
}

func basicAuthHeader(username, password string) string {
	return "Basic " + base64.StdEncoding.EncodeToString([]byte(username+":"+password))
}

func resolveOrCreateContainer(app core.App, userID, collectionName string, spec *calDAVImportTargetSpec, fallbackName string) (string, error) {
	targetID := strings.TrimSpace(spec.TargetID)
	if targetID != "" {
		if collectionName == "calendars" {
			if err := validateImportCalendar(app, userID, targetID); err != nil {
				return "", errors.New("target calendar not found")
			}
		} else {
			if err := validateImportList(app, userID, targetID); err != nil {
				return "", errors.New("target list not found")
			}
		}
		return targetID, nil
	}

	name := strings.TrimSpace(spec.CreateName)
	if name == "" {
		name = strings.TrimSpace(fallbackName)
	}
	if name == "" {
		name = "Imported"
	}
	collection, err := app.FindCollectionByNameOrId(collectionName)
	if err != nil {
		return "", fmt.Errorf("could not load %s collection", collectionName)
	}
	record := core.NewRecord(collection)
	record.Set("owner", userID)
	record.Set("name", name)
	if color := normalizeCalDAVColor(spec.Color); color != "" {
		record.Set("color", color)
	}
	if err := app.Save(record); err != nil {
		return "", fmt.Errorf("could not create %s %q", collectionName, name)
	}
	return record.Id, nil
}

type davMultiStatus struct {
	Responses []davResponse `xml:"response"`
}

type davResponse struct {
	Href      string        `xml:"href"`
	Propstats []davPropstat `xml:"propstat"`
}

type davPropstat struct {
	Status string  `xml:"status"`
	Prop   davProp `xml:"prop"`
}

type davProp struct {
	DisplayName          string              `xml:"displayname"`
	ResourceType         davResourceType     `xml:"resourcetype"`
	CalendarColor        string              `xml:"calendar-color"`
	CurrentUserPrincipal davHrefContainer    `xml:"current-user-principal"`
	CalendarHomeSet      davHrefContainer    `xml:"calendar-home-set"`
	SupportedComponents  davSupportedCompSet `xml:"supported-calendar-component-set"`
	CalendarData         string              `xml:"calendar-data"`
}

type davResourceType struct {
	Items []xml.Name `xml:",any"`
}

func (r davResourceType) has(local string) bool {
	for _, item := range r.Items {
		if strings.EqualFold(item.Local, local) {
			return true
		}
	}
	return false
}

type davHrefContainer struct {
	Href string `xml:"href"`
}

type davSupportedCompSet struct {
	Comps []davComp `xml:"comp"`
}

type davComp struct {
	Name string `xml:"name,attr"`
}

const propfindDiscoverBody = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
  <d:prop>
    <d:resourcetype/>
    <d:displayname/>
    <d:current-user-principal/>
    <c:calendar-home-set/>
    <c:supported-calendar-component-set/>
    <a:calendar-color/>
  </d:prop>
</d:propfind>`

const propfindCalendarsBody = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
  <d:prop>
    <d:resourcetype/>
    <d:displayname/>
    <c:supported-calendar-component-set/>
    <a:calendar-color/>
  </d:prop>
</d:propfind>`

func discoverCalDAVCalendars(ctx context.Context, client *http.Client, baseURL *url.URL, username, password string) ([]calDAVDiscoveredCalendar, error) {
	ms, finalURL, err := doCalDAVPropfind(ctx, client, baseURL, "0", propfindDiscoverBody, username, password)
	if err != nil {
		// Fallback to /.well-known/caldav if root/base URL failed with non-auth error.
		if !strings.HasSuffix(baseURL.Path, "/.well-known/caldav") && !isCalDAVAuthError(err) {
			wellKnown := *baseURL
			wellKnown.Path = "/.well-known/caldav"
			wellKnown.RawQuery = ""
			if wkMS, wkURL, wkErr := doCalDAVPropfind(ctx, client, &wellKnown, "0", propfindDiscoverBody, username, password); wkErr == nil {
				ms, finalURL, err = wkMS, wkURL, nil
			}
		}
		if err != nil {
			return nil, err
		}
	}

	// Check if the supplied URL is already a calendar collection (direct calendar URL fallback).
	if direct, ok := extractDirectCalendar(ms, finalURL); ok {
		return []calDAVDiscoveredCalendar{direct}, nil
	}

	// Look for calendar-home-set directly, or follow current-user-principal -> calendar-home-set.
	homeHref := findPropHref(ms, func(p davProp) string { return p.CalendarHomeSet.Href })
	if homeHref == "" {
		principalHref := findPropHref(ms, func(p davProp) string { return p.CurrentUserPrincipal.Href })
		if principalHref != "" {
			principalURL, err := resolveDAVHref(finalURL, principalHref)
			if err != nil {
				return nil, errors.New("invalid CalDAV principal URL")
			}
			pMS, pFinalURL, err := doCalDAVPropfind(ctx, client, principalURL, "0", propfindDiscoverBody, username, password)
			if err != nil {
				return nil, err
			}
			homeHref = findPropHref(pMS, func(p davProp) string { return p.CalendarHomeSet.Href })
			if homeHref != "" {
				finalURL = pFinalURL
			}
		}
	}

	targetURL := finalURL
	if homeHref != "" {
		resolved, err := resolveDAVHref(finalURL, homeHref)
		if err != nil {
			return nil, errors.New("invalid CalDAV calendar-home-set URL")
		}
		targetURL = resolved
	}

	listMS, listFinalURL, err := doCalDAVPropfind(ctx, client, targetURL, "1", propfindCalendarsBody, username, password)
	if err != nil {
		return nil, err
	}

	seen := map[string]struct{}{}
	calendars := make([]calDAVDiscoveredCalendar, 0)
	for _, resp := range listMS.Responses {
		cal, ok := responseToDiscoveredCalendar(resp, listFinalURL)
		if !ok {
			continue
		}
		if _, dup := seen[cal.URL]; dup {
			continue
		}
		seen[cal.URL] = struct{}{}
		calendars = append(calendars, cal)
	}
	return calendars, nil
}

type calDAVAuthError struct {
	status string
}

func (e calDAVAuthError) Error() string {
	return fmt.Sprintf("CalDAV authentication failed (%s)", e.status)
}

func isCalDAVAuthError(err error) bool {
	var authErr calDAVAuthError
	return errors.As(err, &authErr)
}

func doCalDAVPropfind(ctx context.Context, client *http.Client, target *url.URL, depth, body, username, password string) (*davMultiStatus, *url.URL, error) {
	req, err := http.NewRequestWithContext(ctx, "PROPFIND", target.String(), strings.NewReader(body))
	if err != nil {
		return nil, nil, errors.New("invalid CalDAV URL")
	}
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	req.Header.Set("Depth", depth)
	if username != "" {
		req.Header.Set("Authorization", basicAuthHeader(username, password))
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, nil, errors.New("could not connect to CalDAV server")
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return nil, nil, calDAVAuthError{status: resp.Status}
	}
	if resp.StatusCode != http.StatusMultiStatus && resp.StatusCode != http.StatusOK {
		return nil, nil, fmt.Errorf("CalDAV server returned %s", resp.Status)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxCalDAVDiscoverXML+1))
	if err != nil || len(data) > maxCalDAVDiscoverXML {
		return nil, nil, errors.New("CalDAV discovery response is too large")
	}
	var ms davMultiStatus
	if err := xml.Unmarshal(data, &ms); err != nil {
		return nil, nil, errors.New("invalid CalDAV XML response")
	}
	finalURL := target
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL
	}
	return &ms, finalURL, nil
}

func extractDirectCalendar(ms *davMultiStatus, baseURL *url.URL) (calDAVDiscoveredCalendar, bool) {
	for _, resp := range ms.Responses {
		if cal, ok := responseToDiscoveredCalendar(resp, baseURL); ok {
			return cal, true
		}
	}
	return calDAVDiscoveredCalendar{}, false
}

func responseToDiscoveredCalendar(resp davResponse, baseURL *url.URL) (calDAVDiscoveredCalendar, bool) {
	var merged davProp
	isCalendar := false
	isScheduleBox := false
	for _, ps := range resp.Propstats {
		if ps.Status != "" && !strings.Contains(ps.Status, " 200 ") {
			continue
		}
		if ps.Prop.ResourceType.has("calendar") {
			isCalendar = true
		}
		if ps.Prop.ResourceType.has("schedule-inbox") || ps.Prop.ResourceType.has("schedule-outbox") {
			isScheduleBox = true
		}
		if merged.DisplayName == "" && strings.TrimSpace(ps.Prop.DisplayName) != "" {
			merged.DisplayName = strings.TrimSpace(ps.Prop.DisplayName)
		}
		if merged.CalendarColor == "" && strings.TrimSpace(ps.Prop.CalendarColor) != "" {
			merged.CalendarColor = strings.TrimSpace(ps.Prop.CalendarColor)
		}
		if len(merged.SupportedComponents.Comps) == 0 && len(ps.Prop.SupportedComponents.Comps) > 0 {
			merged.SupportedComponents = ps.Prop.SupportedComponents
		}
	}
	if !isCalendar || isScheduleBox {
		return calDAVDiscoveredCalendar{}, false
	}
	resolved, err := resolveDAVHref(baseURL, resp.Href)
	if err != nil {
		return calDAVDiscoveredCalendar{}, false
	}
	name := merged.DisplayName
	if name == "" {
		name = fallbackCalendarName(resolved)
	}
	supportsEvents, supportsTodos := parseSupportedComponents(merged.SupportedComponents.Comps)
	return calDAVDiscoveredCalendar{
		URL:            resolved.String(),
		Name:           name,
		Color:          normalizeCalDAVColor(merged.CalendarColor),
		SupportsEvents: supportsEvents,
		SupportsTodos:  supportsTodos,
	}, true
}

func parseSupportedComponents(comps []davComp) (events, todos bool) {
	if len(comps) == 0 {
		return true, true
	}
	for _, c := range comps {
		switch strings.ToUpper(strings.TrimSpace(c.Name)) {
		case ical.CompEvent:
			events = true
		case ical.CompToDo:
			todos = true
		}
	}
	return events, todos
}

func findPropHref(ms *davMultiStatus, pick func(davProp) string) string {
	for _, resp := range ms.Responses {
		for _, ps := range resp.Propstats {
			if ps.Status != "" && !strings.Contains(ps.Status, " 200 ") {
				continue
			}
			if href := strings.TrimSpace(pick(ps.Prop)); href != "" {
				return href
			}
		}
	}
	return ""
}

func resolveDAVHref(base *url.URL, href string) (*url.URL, error) {
	trimmed := strings.TrimSpace(href)
	if trimmed == "" {
		copied := *base
		return &copied, nil
	}
	ref, err := url.Parse(trimmed)
	if err != nil {
		return nil, err
	}
	return base.ResolveReference(ref), nil
}

func fallbackCalendarName(u *url.URL) string {
	cleaned := strings.TrimRight(u.Path, "/")
	if cleaned == "" {
		return u.Host
	}
	base := path.Base(cleaned)
	if decoded, err := url.PathUnescape(base); err == nil && strings.TrimSpace(decoded) != "" {
		return strings.TrimSpace(decoded)
	}
	return base
}

func normalizeCalDAVColor(raw string) string {
	s := strings.TrimSpace(raw)
	if !strings.HasPrefix(s, "#") {
		return ""
	}
	if len(s) == 9 {
		s = s[:7]
	}
	if len(s) != 7 {
		return ""
	}
	for _, ch := range s[1:] {
		if !((ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F')) {
			return ""
		}
	}
	return strings.ToLower(s)
}

func fetchAndImportCalDAVComponent(ctx context.Context, client *http.Client, app core.App, userID string, calendarURL *url.URL, username, password, componentName, targetID string) (int, error) {
	body := fmt.Sprintf(`<?xml version="1.0" encoding="utf-8"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="%s"/></c:comp-filter></c:filter></c:calendar-query>`, componentName)
	req, err := http.NewRequestWithContext(ctx, "REPORT", calendarURL.String(), strings.NewReader(body))
	if err != nil {
		return 0, errors.New("invalid CalDAV URL")
	}
	req.Header.Set("Content-Type", "application/xml; charset=utf-8")
	req.Header.Set("Depth", "1")
	if username != "" {
		req.Header.Set("Authorization", basicAuthHeader(username, password))
	}
	resp, err := client.Do(req)
	if err != nil {
		return 0, errors.New("could not connect to CalDAV server")
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return 0, calDAVAuthError{status: resp.Status}
	}
	if resp.StatusCode != http.StatusMultiStatus && resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("CalDAV server returned %s", resp.Status)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxCalendarImportSize+1))
	if err != nil || len(data) > maxCalendarImportSize {
		return 0, errors.New("CalDAV response is too large")
	}
	var ms davMultiStatus
	if err := xml.Unmarshal(data, &ms); err != nil {
		return 0, errors.New("invalid CalDAV response")
	}
	count := 0
	for _, response := range ms.Responses {
		for _, ps := range response.Propstats {
			if strings.TrimSpace(ps.Prop.CalendarData) == "" {
				continue
			}
			cal, err := ical.NewDecoder(strings.NewReader(ps.Prop.CalendarData)).Decode()
			if err != nil {
				return count, errors.New("server returned invalid iCalendar data")
			}
			for _, comp := range cal.Children {
				if comp.Name != componentName {
					continue
				}
				if componentName == ical.CompEvent {
					if err := saveImportedEvent(app, userID, targetID, comp); err != nil {
						return count, fmt.Errorf("could not import CalDAV event: %w", err)
					}
				} else {
					if err := saveImportedTodo(app, userID, targetID, comp); err != nil {
						return count, fmt.Errorf("could not import CalDAV task: %w", err)
					}
				}
				count++
			}
		}
	}
	return count, nil
}
