package app

import (
	"net/http"
	"strings"
	"testing"

	"github.com/pocketbase/pocketbase/core"
)

func TestValidateEntryContainerEnforcesOwnerKindAndArchive(t *testing.T) {
	testApp, owner, other := newNotificationTestApp(t)
	defer testApp.Cleanup()
	list := addOwnedContainer(t, testApp, "lists", owner.Id, "Tasks")
	foreign := addOwnedContainer(t, testApp, "lists", other.Id, "Other")
	calendar := addOwnedContainer(t, testApp, "calendars", owner.Id, "Events")

	if err := validateEntryContainer(testApp, "todos", list.Id, owner.Id); err != nil {
		t.Fatal(err)
	}
	if err := validateEntryContainer(testApp, "todos", foreign.Id, owner.Id); err == nil {
		t.Fatal("foreign list was accepted")
	}
	if err := validateEntryContainer(testApp, "todos", calendar.Id, owner.Id); err == nil {
		t.Fatal("calendar was accepted for a task")
	}
	list.Set("archived", true)
	if err := testApp.Save(list); err != nil {
		t.Fatal(err)
	}
	if err := validateEntryContainer(testApp, "todos", list.Id, owner.Id); err == nil || !strings.Contains(err.Error(), "archived") {
		t.Fatalf("archived list error = %v", err)
	}
}

func addOwnedContainer(t *testing.T, app core.App, collectionName, owner, name string) *core.Record {
	t.Helper()
	collection, err := app.FindCollectionByNameOrId(collectionName)
	if err != nil {
		t.Fatal(err)
	}
	record := core.NewRecord(collection)
	record.Set("owner", owner)
	record.Set("name", name)
	if err := app.Save(record); err != nil {
		t.Fatal(err)
	}
	return record
}

func TestAddressBookNonEmptyDeleteAndNotificationDirectWriteBlocked(t *testing.T) {
	server := newHTTPIntegrationServer(t)
	owner := integrationUser(t, server.app, "ab-owner@example.test")
	token := authToken(t, server, owner.GetString("email"))
	book := integrationRecord(t, server.app, "address_books", map[string]any{"owner": owner.Id, "name": "Friends"})
	integrationRecord(t, server.app, "contacts", map[string]any{"owner": owner.Id, "address_book": book.Id, "formatted_name": "Alice", "uid": "alice-1"})

	status, _, body := integrationRequest(t, server, http.MethodDelete, "/api/collections/address_books/records/"+book.Id, "", bearerHeaders(token))
	if status != http.StatusBadRequest {
		t.Fatalf("expected 400 deleting non-empty address book, got %d body=%s", status, body)
	}

	jsonHeaders := http.Header{"Authorization": {"Bearer " + token}, "Content-Type": {"application/json"}}
	status, _, body = integrationRequest(t, server, http.MethodPost, "/api/collections/notifications/records", `{"owner":"`+owner.Id+`","title":"Forged"}`, jsonHeaders)
	if status != http.StatusForbidden {
		t.Fatalf("expected 403 creating notification directly, got %d body=%s", status, body)
	}

	status, _, body = integrationRequest(t, server, http.MethodPost, "/api/collections/reminders/records", `{"owner":"`+owner.Id+`","key":"forged","target_kind":"task","target_id":"x","channel":"in_app","status":"pending"}`, jsonHeaders)
	if status != http.StatusForbidden {
		t.Fatalf("expected 403 creating reminder directly, got %d body=%s", status, body)
	}
}
