// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package session

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/thunder-id/thunderid/tests/integration/testutils"
)

// An administrator can list a user's live sessions, with the device, the IP and the participating
// application recorded at sign-in, and the response carries no credential.
func (ts *SessionAPITestSuite) TestAdminListsUserSessions() {
	userID := ts.createUser("session_api_admin_user")
	ts.signIn(ts.newSessionClient(), "session_api_admin_user", "openid", "admin_1")

	var list testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClient(), "/sessions?userId="+url.QueryEscape(userID), &list)

	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(1, list.TotalResults, "one sign-in makes one session")
	ts.Require().Len(list.Sessions, 1)
	got := list.Sessions[0]
	ts.Equal(userID, got.UserID)
	ts.Equal("session_api_admin_user", got.UserDisplayName, "the user's display attribute is resolved")
	ts.NotEmpty(got.UserAgent, "the sign-in's User-Agent is recorded")
	ts.NotEmpty(got.CreationIP, "the IP the session was created from is recorded")
	ts.NotEmpty(got.LastActiveIP, "the sign-in's IP is recorded")
	ts.Nil(got.IsCurrent, "admin listings don't mark a current session")
	ts.Require().Len(got.Participants, 1)
	ts.Equal(ts.applicationID, got.Participants[0].AppID)
	ts.Equal(appName, got.Participants[0].AppName)
	for _, secret := range []string{"handle", "tfid", "tokenFamily", "context"} {
		ts.NotContains(strings.ToLower(raw), strings.ToLower(secret), "the response must not carry %s", secret)
	}
}

// A second application that signs in over SSO joins the existing session rather than starting one, so the
// session is listed once with both applications, in the order they joined, and appears under either one.
func (ts *SessionAPITestSuite) TestSSOJoinListsBothApplications() {
	userID := ts.createUser("session_api_join_user")
	joinAppID := ts.createApplication("SessionAPIJoinApp", joinClientID, joinClientSecret,
		[]string{"authorization_code", "refresh_token"})
	defer ts.logCleanup("application", joinAppID, testutils.DeleteApplication)

	client := ts.newSessionClient()
	ts.signIn(client, "session_api_join_user", "openid", "join_1")
	ts.Require().True(ts.ssoSatisfies(client, joinClientID, "join_2"),
		"the second application must be signed in over SSO for this test to mean anything")

	var list testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClient(), "/sessions?userId="+url.QueryEscape(userID), &list)

	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(1, list.TotalResults, "an SSO sign-in joins the session instead of starting one")
	got := list.Sessions[0]
	ts.Require().Len(got.Participants, 2)
	ts.Equal(ts.applicationID, got.Participants[0].AppID, "the application that started the session is first")
	ts.Equal(joinAppID, got.Participants[1].AppID)
	ts.Equal("SessionAPIJoinApp", got.Participants[1].AppName)

	var byApp testutils.SessionListView
	status, raw = ts.getSessions(testutils.GetHTTPClient(), "/sessions?appId="+url.QueryEscape(joinAppID), &byApp)

	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Len(byApp.Sessions, 1)
	ts.Equal(got.ID, byApp.Sessions[0].ID, "the joining application lists the same session")
}

// Listing by application finds the sessions the application has joined, and paging splits them with the
// filter carried into the links.
func (ts *SessionAPITestSuite) TestListByApplicationPages() {
	ts.createUser("session_api_app_user")
	ts.signIn(ts.newSessionClient(), "session_api_app_user", "openid", "app_1")
	ts.signIn(ts.newSessionClient(), "session_api_app_user", "openid", "app_2")

	var list testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClient(),
		"/sessions?appId="+url.QueryEscape(ts.applicationID)+"&limit=1", &list)

	ts.Require().Equal(http.StatusOK, status, raw)
	ts.GreaterOrEqual(list.TotalResults, 2, "both sign-ins joined the application")
	ts.Equal(1, list.Count, "limit caps the page")
	ts.Require().Len(list.Sessions, 1)
	ts.Require().Len(list.Sessions[0].Participants, 1)
	ts.Equal(ts.applicationID, list.Sessions[0].Participants[0].AppID)
	var next string
	for _, l := range list.Links {
		if l.Rel == "next" {
			next = l.Href
		}
	}
	ts.Contains(next, "appId="+url.QueryEscape(ts.applicationID), "the next link keeps the filter")
}

// A signed-in user lists only their own sessions with GET /users/me/sessions, and the session that issued the
// access token is marked as current.
func (ts *SessionAPITestSuite) TestSelfListMarksCurrentSession() {
	userID := ts.createUser("session_api_self_user")
	ts.signIn(ts.newSessionClient(), "session_api_self_user", "openid", "self_1")
	tokens := ts.signIn(ts.newSessionClient(), "session_api_self_user", "openid", "self_2")

	var list testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClientWithToken(tokens.AccessToken),
		"/users/me/sessions?userId=someone-else", &list)

	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(2, list.TotalResults, "each browser holds its own session")
	current := 0
	for _, s := range list.Sessions {
		ts.Equal(userID, s.UserID, "a userId parameter can't widen /users/me/sessions")
		ts.Empty(s.UserDisplayName, "own sessions don't resolve the user's name")
		ts.Require().NotNil(s.IsCurrent, "own sessions always say whether they are current")
		if *s.IsCurrent {
			current++
		}
	}
	ts.Equal(1, current, "exactly the session behind the token is current")
}

// A session that has been signed out no longer appears in either listing.
func (ts *SessionAPITestSuite) TestSignedOutSessionIsNotListed() {
	userID := ts.createUser("session_api_signout_user")
	client := ts.newSessionClient()
	signedOut := ts.signIn(client, "session_api_signout_user", "openid", "signout_1")
	kept := ts.signIn(ts.newSessionClient(), "session_api_signout_user", "openid", "signout_2")
	path := "/sessions?userId=" + url.QueryEscape(userID)

	var before testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClient(), path, &before)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(2, before.TotalResults)

	ts.signOut(client, signedOut.IDToken, "signout_3")

	var after testutils.SessionListView
	status, raw = ts.getSessions(testutils.GetHTTPClient(), path, &after)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Equal(1, after.TotalResults, "the signed-out session is gone from the admin list")

	var mine testutils.SessionListView
	status, raw = ts.getSessions(testutils.GetHTTPClientWithToken(kept.AccessToken), "/users/me/sessions", &mine)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Equal(1, mine.TotalResults, "the signed-out session is gone from the user's own list")
}

// Listing another user's sessions needs org:session:view or the system permission, which a regular user lacks.
func (ts *SessionAPITestSuite) TestRegularUserCannotListOthers() {
	userID := ts.createUser("session_api_forbidden_user")
	tokens := ts.signIn(ts.newSessionClient(), "session_api_forbidden_user", "openid", "forbidden_1")

	status, _ := ts.getSessions(testutils.GetHTTPClientWithToken(tokens.AccessToken),
		"/sessions?userId="+url.QueryEscape(userID), nil)

	ts.Equal(http.StatusForbidden, status)
}

// An application shared into a child organization unit joins the user's session under it, as an organization
// switch does. An administrator with org:session:view in the child sees the session with only the child's
// participant, and the system permission sees both. The user's token in each unit sees only the participant of
// the unit its own sign-in was recorded under, which the server reads from the participant holding the token's
// family, not from the token's claims.
func (ts *SessionAPITestSuite) TestOrgAdminSeesOnlyItsOU() {
	const (
		listedUser = "session_api_ou_user"
		orgAdmin   = "session_api_ou_admin"
		identifier = "https://session-api-ou.example.com/system"
	)
	childOUID, err := testutils.CreateOrganizationUnit(testutils.OrganizationUnit{
		Handle: "session-api-child", Name: "session-api-child", Parent: &testOUID,
	})
	ts.Require().NoError(err, "create the child OU")
	ts.childOUIDs = append(ts.childOUIDs, childOUID)

	userID := ts.createUser(listedUser)
	ts.shareUserInto(userID, childOUID)
	appID := ts.createApplication("SessionAPIOUApp", ouClientID, clientSecret,
		[]string{"authorization_code", tokenExchangeGrant})
	defer ts.logCleanup("application", appID, testutils.DeleteApplication)
	ts.Require().NoError(testutils.ShareApplicationWithChildUnits(appID), "share the app into the child")

	first := ts.signIn(ts.newSessionClient(), listedUser, deviceSSOScope, "ou_1")
	childToken := ts.exchangeDeviceSecret("/ou/"+childOUID+"/oauth2/token", ouClientID, clientSecret,
		first.DeviceSecret)

	adminID := ts.createUser(orgAdmin)
	ts.shareUserInto(adminID, childOUID)
	rsID, err := testutils.CreateOrgScopedResourceServer(childOUID, "Session API RS", identifier, "session")
	ts.Require().NoError(err, "create the child's resource server")
	defer ts.logCleanup("resource server", rsID, testutils.DeleteResourceServerWithChildren)
	roleID, err := testutils.CreateRole(testutils.Role{
		Name: "SessionAPI_OUSessionViewer",
		OUID: childOUID,
		Permissions: []testutils.ResourcePermissions{
			{ResourceServerID: rsID, Permissions: []string{"org:session:view"}},
		},
		Assignments: []testutils.Assignment{{ID: adminID, Type: "user"}},
	})
	ts.Require().NoError(err, "create the child's session viewer role")
	defer ts.logCleanup("role", roleID, testutils.DeleteRole)
	var signInApps testutils.OUSignInApps
	defer func() { ts.NoError(signInApps.DeleteAll()) }()
	token, err := signInApps.ObtainAccessToken(childOUID, "org:session:view", orgAdmin, testPassword, identifier)
	ts.Require().NoError(err, "obtain the child administrator's token")
	ts.Require().Equal(childOUID, ts.tokenClaim(token.AccessToken, "ouId"), "the token names the child")
	orgClient := testutils.GetHTTPClientWithToken(token.AccessToken)

	var byUser testutils.SessionListView
	status, raw := ts.getSessions(orgClient, "/sessions?userId="+url.QueryEscape(userID), &byUser)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(1, byUser.TotalResults, raw)
	ts.Require().Len(byUser.Sessions[0].Participants, 1, "only the child's participant is shown")
	ts.Equal(appID, byUser.Sessions[0].Participants[0].AppID)
	ts.Equal(childOUID, byUser.Sessions[0].Participants[0].OUID)

	var bySuiteApp testutils.SessionListView
	status, raw = ts.getSessions(orgClient, "/sessions?appId="+url.QueryEscape(ts.applicationID), &bySuiteApp)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Zero(bySuiteApp.TotalResults, "the suite's app signed in under the parent only")

	var all testutils.SessionListView
	status, raw = ts.getSessions(testutils.GetHTTPClient(), "/sessions?userId="+url.QueryEscape(userID), &all)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Require().Equal(1, all.TotalResults, raw)
	ts.Len(all.Sessions[0].Participants, 2, "the system administrator sees both units")

	recordedOU := ts.participantOUs(all.Sessions[0].ID)
	ts.Require().Equal(childOUID, recordedOU[ts.tokenClaim(childToken, "tfid")],
		"the exchange is recorded under the child")
	parentOUID := recordedOU[ts.tokenClaim(first.AccessToken, "tfid")]
	ts.Require().NotEqual(childOUID, parentOUID, "the first sign-in is recorded under the parent")

	for _, tc := range []struct {
		name, token, ouID string
	}{
		{"parent", first.AccessToken, parentOUID},
		{"child", childToken, childOUID},
	} {
		var own testutils.SessionListView
		status, raw = ts.getSessions(testutils.GetHTTPClientWithToken(tc.token), "/users/me/sessions", &own)
		ts.Require().Equal(http.StatusOK, status, raw)
		ts.Require().Equal(1, own.TotalResults, raw)
		ts.Require().Len(own.Sessions[0].Participants, 1, "the user's %s token sees only its unit", tc.name)
		ts.Equal(tc.ouID, own.Sessions[0].Participants[0].OUID, tc.name)
		ts.Require().NotNil(own.Sessions[0].IsCurrent)
		ts.True(*own.Sessions[0].IsCurrent, "the %s token's session is the current one", tc.name)
	}
}

// Both listings need an access token.
func (ts *SessionAPITestSuite) TestRequiresAuthentication() {
	for _, path := range []string{"/sessions?userId=any", "/users/me/sessions"} {
		status, _ := ts.getSessions(testutils.GetRawHTTPClient(), path, nil)
		ts.Equal(http.StatusUnauthorized, status, path)
	}
}

// The admin list needs exactly one filter.
func (ts *SessionAPITestSuite) TestListNeedsOneFilter() {
	for _, path := range []string{"/sessions", "/sessions?userId=a&appId=b"} {
		status, _ := ts.getSessions(testutils.GetHTTPClient(), path, nil)
		ts.Equal(http.StatusBadRequest, status, path)
	}
}

// Both listings reject a limit outside 1 to 100 or a negative offset, and accept a valid page.
func (ts *SessionAPITestSuite) TestValidatesPagination() {
	for path, wantCode := range map[string]string{
		"/sessions?userId=any&limit=0":   "SSM-1002",
		"/sessions?userId=any&limit=101": "SSM-1002",
		"/sessions?userId=any&limit=x":   "SSM-1002",
		"/sessions?userId=any&offset=-1": "SSM-1003",
		"/sessions?userId=any&offset=x":  "SSM-1003",
		"/users/me/sessions?limit=0":     "SSM-1002",
	} {
		status, raw := ts.getSessions(testutils.GetHTTPClient(), path, nil)
		ts.Equal(http.StatusBadRequest, status, path)
		ts.Contains(raw, wantCode, path)
	}

	var page testutils.SessionListView
	status, raw := ts.getSessions(testutils.GetHTTPClient(), "/sessions?userId=any&limit=5&offset=10", &page)
	ts.Require().Equal(http.StatusOK, status, raw)
	ts.Zero(page.Count)
}
