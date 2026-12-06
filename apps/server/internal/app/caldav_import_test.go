package app

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/pocketbase/pocketbase/core"
)

func TestCalDAVImportDiscoverAndImportFlow(t *testing.T) {
	allowPrivateCalDAVHosts = true
	t.Cleanup(func() { allowPrivateCalDAVHosts = false })
	eventTitle := "Remote Standup"
	todoTitle := "Buy Milk"

	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, pass, ok := r.BasicAuth()
		if !ok || user != "alice" || pass != "secret" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		switch {
		case r.Method == "PROPFIND" && r.URL.Path == "/dav/":
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.WriteHeader(http.StatusMultiStatus)
			_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:">
  <d:response>
    <d:href>/dav/</d:href>
    <d:propstat>
      <d:prop><d:current-user-principal><d:href>/dav/principals/alice/</d:href></d:current-user-principal></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
		case r.Method == "PROPFIND" && r.URL.Path == "/dav/principals/alice/":
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.WriteHeader(http.StatusMultiStatus)
			_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/principals/alice/</d:href>
    <d:propstat>
      <d:prop><c:calendar-home-set><d:href>/dav/calendars/alice/</d:href></c:calendar-home-set></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
		case r.Method == "PROPFIND" && r.URL.Path == "/dav/calendars/alice/":
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.WriteHeader(http.StatusMultiStatus)
			_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:a="http://apple.com/ns/ical/">
  <d:response>
    <d:href>/dav/calendars/alice/</d:href>
    <d:propstat>
      <d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/dav/calendars/alice/work/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><c:calendar/></d:resourcetype>
        <d:displayname>Work</d:displayname>
        <a:calendar-color>#3B82F6FF</a:calendar-color>
        <c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/dav/calendars/alice/personal/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><c:calendar/></d:resourcetype>
        <d:displayname>Personal</d:displayname>
        <a:calendar-color>#10B981</a:calendar-color>
        <c:supported-calendar-component-set><c:comp name="VEVENT"/><c:comp name="VTODO"/></c:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
  <d:response>
    <d:href>/dav/calendars/alice/inbox/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><c:calendar/><c:schedule-inbox/></d:resourcetype>
        <d:displayname>Inbox</d:displayname>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
		case r.Method == "PROPFIND" && r.URL.Path == "/dav/calendars/alice/work/":
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.WriteHeader(http.StatusMultiStatus)
			_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>/dav/calendars/alice/work/</d:href>
    <d:propstat>
      <d:prop>
        <d:resourcetype><d:collection/><c:calendar/></d:resourcetype>
        <d:displayname>Work</d:displayname>
        <c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set>
      </d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
		case r.Method == "REPORT" && (r.URL.Path == "/dav/calendars/alice/work/" || r.URL.Path == "/dav/calendars/alice/personal/"):
			rawBody, _ := io.ReadAll(r.Body)
			w.Header().Set("Content-Type", "application/xml; charset=utf-8")
			w.WriteHeader(http.StatusMultiStatus)
			if strings.Contains(string(rawBody), `name="VTODO"`) {
				_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>`+r.URL.Path+`t1.ics</d:href>
    <d:propstat>
      <d:prop><c:calendar-data>BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VTODO
UID:todo-remote-1
SUMMARY:`+todoTitle+`
STATUS:NEEDS-ACTION
END:VTODO
END:VCALENDAR</c:calendar-data></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
				return
			}
			_, _ = io.WriteString(w, `<?xml version="1.0" encoding="utf-8"?>
<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:response>
    <d:href>`+r.URL.Path+`e1.ics</d:href>
    <d:propstat>
      <d:prop><c:calendar-data>BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:event-remote-`+strings.Trim(r.URL.Path, "/")+`
SUMMARY:`+eventTitle+`
DTSTART:20261210T090000Z
DTEND:20261210T100000Z
END:VEVENT
END:VCALENDAR</c:calendar-data></d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>
</d:multistatus>`)
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer remote.Close()

	testApp, user, existingCal := newCalendarTestApp(t)
	defer testApp.Cleanup()

	callJSON := func(handler func(*core.RequestEvent) error, auth *core.Record, payload any) (*httptest.ResponseRecorder, error) {
		body, err := json.Marshal(payload)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodPost, "/api/test", bytes.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		rec := httptest.NewRecorder()
		re := &core.RequestEvent{App: testApp, Auth: auth}
		re.Request = req
		re.Response = rec
		return rec, handler(re)
	}

	// 1. Discover from root /dav/
	rec, err := callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL:      remote.URL + "/dav/",
		Username: "alice",
		Password: "secret",
	})
	if err != nil {
		t.Fatalf("discover failed: %v", err)
	}
	var discResp calDAVDiscoverResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &discResp); err != nil {
		t.Fatalf("decode discover response: %v", err)
	}
	if len(discResp.Calendars) != 2 {
		t.Fatalf("expected 2 discovered calendars (inbox skipped), got %d: %+v", len(discResp.Calendars), discResp.Calendars)
	}
	if discResp.Calendars[0].Name != "Work" || discResp.Calendars[0].Color != "#3b82f6" || !discResp.Calendars[0].SupportsEvents || discResp.Calendars[0].SupportsTodos {
		t.Fatalf("unexpected first calendar: %+v", discResp.Calendars[0])
	}
	if discResp.Calendars[1].Name != "Personal" || !discResp.Calendars[1].SupportsEvents || !discResp.Calendars[1].SupportsTodos {
		t.Fatalf("unexpected second calendar: %+v", discResp.Calendars[1])
	}

	// 2. Direct calendar URL fallback
	rec, err = callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL:      remote.URL + "/dav/calendars/alice/work/",
		Username: "alice",
		Password: "secret",
	})
	if err != nil {
		t.Fatalf("direct discover failed: %v", err)
	}
	var directResp calDAVDiscoverResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &directResp); err != nil {
		t.Fatal(err)
	}
	if len(directResp.Calendars) != 1 || directResp.Calendars[0].Name != "Work" {
		t.Fatalf("unexpected direct discovery: %+v", directResp.Calendars)
	}

	// 3. Import Work -> existing calendar, Personal -> new calendar + new list
	rec, err = callJSON(importCalDAV, user, calDAVImportRequest{
		Username: "alice",
		Password: "secret",
		Sources: []calDAVImportSourceInput{
			{
				URL:    discResp.Calendars[0].URL,
				Name:   "Work",
				Events: &calDAVImportTargetSpec{TargetID: existingCal.Id},
			},
			{
				URL:    discResp.Calendars[1].URL,
				Name:   "Personal",
				Events: &calDAVImportTargetSpec{CreateName: "Personal Imported", Color: "#10b981"},
				Todos:  &calDAVImportTargetSpec{CreateName: "Personal Tasks", Color: "#10b981"},
			},
		},
	})
	if err != nil {
		t.Fatalf("import failed: %v", err)
	}
	var impResp calDAVImportResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &impResp); err != nil {
		t.Fatal(err)
	}
	if impResp.TotalEvents != 2 || impResp.TotalTodos != 1 {
		t.Fatalf("expected 2 events and 1 todo imported, got %+v", impResp)
	}
	if impResp.Results[1].CalendarID == "" || impResp.Results[1].ListID == "" {
		t.Fatalf("expected new calendarId and listId, got %+v", impResp.Results[1])
	}

	// 4. Re-import with updated titles -> repeatable, upserts by UID without duplicates
	eventTitle = "Remote Standup Updated"
	todoTitle = "Buy Oat Milk"
	rec, err = callJSON(importCalDAV, user, calDAVImportRequest{
		Username: "alice",
		Password: "secret",
		Sources: []calDAVImportSourceInput{
			{
				URL:    discResp.Calendars[0].URL,
				Name:   "Work",
				Events: &calDAVImportTargetSpec{TargetID: existingCal.Id},
			},
			{
				URL:    discResp.Calendars[1].URL,
				Name:   "Personal",
				Events: &calDAVImportTargetSpec{TargetID: impResp.Results[1].CalendarID},
				Todos:  &calDAVImportTargetSpec{TargetID: impResp.Results[1].ListID},
			},
		},
	})
	if err != nil {
		t.Fatalf("re-import failed: %v", err)
	}
	events, err := testApp.FindAllRecords("events")
	if err != nil {
		t.Fatal(err)
	}
	if len(events) != 2 {
		t.Fatalf("expected 2 deduplicated events after re-import, got %d", len(events))
	}
	if events[0].GetString("title") != "Remote Standup Updated" {
		t.Fatalf("expected updated event title, got %q", events[0].GetString("title"))
	}
	todos, err := testApp.FindAllRecords("todos")
	if err != nil {
		t.Fatal(err)
	}
	if len(todos) != 1 || todos[0].GetString("title") != "Buy Oat Milk" {
		t.Fatalf("expected 1 updated todo, got %d", len(todos))
	}

	// 5. Auth failure and invalid scheme
	if _, err := callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL:      remote.URL + "/dav/",
		Username: "alice",
		Password: "wrong",
	}); err == nil {
		t.Fatal("expected error for wrong password")
	}
	if _, err := callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL: "file:///etc/passwd",
	}); err == nil {
		t.Fatal("expected error for non-http scheme")
	}
	if _, err := callJSON(discoverCalDAV, nil, calDAVDiscoverRequest{
		URL: remote.URL + "/dav/",
	}); err == nil {
		t.Fatal("expected error for unauthenticated request")
	}

	// 6. Saved encrypted CalDAV account: fails without key, succeeds with key, never stores plaintext
	t.Setenv(calDAVEncryptionKeyEnv, "")
	if _, err := callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL:         remote.URL + "/dav/",
		Username:    "alice",
		Password:    "secret",
		SaveAccount: true,
		AccountName: "Homelab Nextcloud",
	}); err == nil {
		t.Fatal("expected error saving password without TASKBOARD_CALDAV_ENCRYPTION_KEY")
	}

	t.Setenv(calDAVEncryptionKeyEnv, "super-secret-homelab-key")
	rec, err = callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		URL:         remote.URL + "/dav/",
		Username:    "alice",
		Password:    "secret",
		SaveAccount: true,
		AccountName: "Homelab Nextcloud",
	})
	if err != nil {
		t.Fatalf("discover + saveAccount failed: %v", err)
	}
	var savedDiscResp calDAVDiscoverResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &savedDiscResp); err != nil {
		t.Fatal(err)
	}
	if savedDiscResp.AccountID == "" {
		t.Fatal("expected saved accountId in discover response")
	}
	storedRec, err := testApp.FindRecordById("caldav_accounts", savedDiscResp.AccountID)
	if err != nil {
		t.Fatalf("find saved caldav_accounts record: %v", err)
	}
	if enc := storedRec.GetString("password_enc"); enc == "" || enc == "secret" || strings.Contains(enc, "secret") {
		t.Fatalf("expected encrypted password_enc, got %q", enc)
	}

	// Discover and import using saved accountId (no password sent in request)
	rec, err = callJSON(discoverCalDAV, user, calDAVDiscoverRequest{
		AccountID: savedDiscResp.AccountID,
	})
	if err != nil {
		t.Fatalf("discover by accountId failed: %v", err)
	}
	rec, err = callJSON(importCalDAV, user, calDAVImportRequest{
		AccountID: savedDiscResp.AccountID,
		Sources: []calDAVImportSourceInput{
			{
				URL:    discResp.Calendars[0].URL,
				Name:   "Work",
				Events: &calDAVImportTargetSpec{TargetID: existingCal.Id},
			},
		},
	})
	if err != nil {
		t.Fatalf("import by accountId failed: %v", err)
	}
}

func TestCalDAVImportBlocksPrivateAndLoopbackHosts(t *testing.T) {
	allowPrivateCalDAVHosts = false
	for _, raw := range []string{
		"http://127.0.0.1:8080/dav/",
		"http://localhost/dav/",
		"http://169.254.169.254/latest/meta-data/",
		"http://10.0.0.1/dav/",
		"http://[::1]/dav/",
	} {
		if _, err := parseCalDAVURL(raw); err == nil {
			t.Fatalf("expected parseCalDAVURL(%q) to fail", raw)
		}
	}

	remote := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer remote.Close()

	origin, _ := url.Parse(remote.URL)
	client := newCalDAVHTTPClient(origin, "", "")
	if _, err := client.Get(remote.URL); err == nil {
		t.Fatalf("expected HTTP client to block loopback dial to %s", remote.URL)
	}
}

func TestCalDAVImportDoesNotLeakAuthOnHTTPSDowngrade(t *testing.T) {
	origin, _ := url.Parse("https://cal.example.com/dav/")
	client := newCalDAVHTTPClient(origin, "alice", "secret")

	req, _ := http.NewRequest(http.MethodGet, "http://cal.example.com/dav/next", nil)
	req.Header.Set("Authorization", basicAuthHeader("alice", "secret"))
	if err := client.CheckRedirect(req, []*http.Request{req}); err != nil {
		t.Fatalf("unexpected redirect error: %v", err)
	}
	if got := req.Header.Get("Authorization"); got != "" {
		t.Fatalf("expected Authorization header to be stripped on https->http downgrade, got %q", got)
	}

	httpsReq, _ := http.NewRequest(http.MethodGet, "https://cal.example.com/dav/next", nil)
	if err := client.CheckRedirect(httpsReq, []*http.Request{httpsReq}); err != nil {
		t.Fatalf("unexpected redirect error: %v", err)
	}
	if got := httpsReq.Header.Get("Authorization"); got != basicAuthHeader("alice", "secret") {
		t.Fatalf("expected Authorization header on same-host https redirect, got %q", got)
	}
}
