// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

// Package session holds integration tests for the session management API: listing the live SSO sessions of a
// user or an application as an administrator, and listing your own.
package session

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"

	"github.com/stretchr/testify/suite"

	"github.com/thunder-id/thunderid/tests/integration/testutils"
)

const (
	clientID     = "session_api_test_client"
	clientSecret = "session_api_test_secret" //nolint:gosec // test credential
	appName      = "SessionAPITestApp"
	redirectURI  = "https://localhost:3000"
	// postLogoutRedirectURI must be registered on the client for the RP-initiated logout redirect to be honoured.
	postLogoutRedirectURI = "https://localhost:3000/logged-out"
	testPassword          = "testpass123"

	// joinClientID is a further application on the suite's flow, which joins a session over SSO.
	joinClientID     = "session_api_join_client"
	joinClientSecret = "session_api_join_secret" //nolint:gosec // test credential

	// ouClientID is an application shared into child organization units, which joins a session under one of
	// them by exchanging a device secret.
	ouClientID = "session_api_ou_client"

	deviceSSOScope     = "openid device_sso"
	tokenExchangeGrant = "urn:ietf:params:oauth:grant-type:token-exchange"
	jwtTokenType       = "urn:ietf:params:oauth:token-type:jwt"
)

var (
	testOUID string

	testUserType = testutils.UserType{
		Handle:           "session-api-person",
		DisplayName:      "Session API Person",
		SystemAttributes: &testutils.UserTypeSystemAttributes{Display: "username"},
		Schema: map[string]interface{}{
			"username": map[string]interface{}{"type": "string"},
			"password": map[string]interface{}{"type": "string", "credential": true},
			"email":    map[string]interface{}{"type": "string"},
		},
	}

	testOU = testutils.OrganizationUnit{
		Handle:      "session-api-test-ou",
		Name:        "Session API Test OU",
		Description: "Organization unit for session management API integration testing",
	}

	// credentialInputs are the inputs of the credential prompt and of the executor that checks them.
	credentialInputs = []map[string]interface{}{
		{"ref": "input_001", "identifier": "username", "type": "TEXT_INPUT", "required": true},
		{"ref": "input_002", "identifier": "password", "type": "PASSWORD_INPUT", "required": true},
	}

	// ssoAuthFlow signs in with credentials and records an SSO session, which a later sign-in in the same
	// browser reuses without a prompt.
	ssoAuthFlow = testutils.Flow{
		Name:     "Session API Test Auth Flow",
		FlowType: "AUTHENTICATION",
		Handle:   "auth_flow_session_api_test",
		Nodes: []map[string]interface{}{
			{"id": "start", "type": "START", "onSuccess": "sso_check"},
			{
				"id":         "sso_check",
				"type":       "TASK_EXECUTION",
				"executor":   map[string]interface{}{"name": "SSOCheckExecutor"},
				"properties": map[string]interface{}{"checkpointRef": "session_main"},
				"onSuccess":  "session_main",
				"onFailure":  "prompt_credentials",
			},
			{
				"id":   "prompt_credentials",
				"type": "PROMPT",
				"prompts": []map[string]interface{}{{
					"inputs": credentialInputs,
					"action": map[string]interface{}{"ref": "action_001", "nextNode": "credentials_auth"},
				}},
			},
			{
				"id":   "credentials_auth",
				"type": "TASK_EXECUTION",
				"executor": map[string]interface{}{
					"name":   "CredentialsAuthExecutor",
					"inputs": credentialInputs,
				},
				"onSuccess":    "session_main",
				"onIncomplete": "prompt_credentials",
			},
			{
				"id":        "session_main",
				"type":      "TASK_EXECUTION",
				"executor":  map[string]interface{}{"name": "SessionExecutor"},
				"onSuccess": "authorization_check",
			},
			{
				"id":        "authorization_check",
				"type":      "TASK_EXECUTION",
				"executor":  map[string]interface{}{"name": "AuthorizationExecutor"},
				"onSuccess": "auth_assert",
			},
			{
				"id":        "auth_assert",
				"type":      "TASK_EXECUTION",
				"executor":  map[string]interface{}{"name": "AuthAssertExecutor"},
				"onSuccess": "end",
			},
			{"id": "end", "type": "END"},
		},
	}

	// signOutFlow ends the SSO session the sign-in flow recorded.
	signOutFlow = testutils.Flow{
		Name:     "Session API Test Sign-Out Flow",
		FlowType: "SIGNOUT",
		Handle:   "signout_flow_session_api_test",
		Nodes: []map[string]interface{}{
			{"id": "start", "type": "START", "onSuccess": "session_signout"},
			{
				"id":        "session_signout",
				"type":      "TASK_EXECUTION",
				"executor":  map[string]interface{}{"name": "SessionSignOutExecutor"},
				"onSuccess": "end",
			},
			{"id": "end", "type": "END"},
		},
	}
)

// SessionAPITestSuite exercises the session management API against the live server.
type SessionAPITestSuite struct {
	suite.Suite
	userTypeID    string
	authFlowID    string
	signOutFlowID string
	applicationID string
	userIDs       []string
	// childOUIDs are deleted after the users, which can be shared into them, and before the suite's own unit.
	childOUIDs []string
}

func TestSessionAPITestSuite(t *testing.T) {
	suite.Run(t, new(SessionAPITestSuite))
}

func (ts *SessionAPITestSuite) SetupSuite() {
	ouID, err := testutils.CreateOrganizationUnit(testOU)
	ts.Require().NoError(err, "Failed to create the test organization unit")
	testOUID = ouID

	testUserType.OUID = ouID
	ts.userTypeID, err = testutils.CreateUserType(testUserType)
	ts.Require().NoError(err, "Failed to create the test user type")

	ts.authFlowID, err = testutils.CreateFlow(ssoAuthFlow)
	ts.Require().NoError(err, "Failed to create the SSO sign-in flow")
	ts.signOutFlowID, err = testutils.CreateFlow(signOutFlow)
	ts.Require().NoError(err, "Failed to create the sign-out flow")

	ts.applicationID = ts.createApplication(appName, clientID, clientSecret,
		[]string{"authorization_code", "refresh_token"})
}

func (ts *SessionAPITestSuite) TearDownSuite() {
	if ts.applicationID != "" {
		ts.logCleanup("application", ts.applicationID, testutils.DeleteApplication)
	}
	for _, userID := range ts.userIDs {
		ts.logCleanup("user", userID, testutils.DeleteUser)
	}
	for _, ouID := range ts.childOUIDs {
		ts.logCleanup("organization unit", ouID, testutils.DeleteOrganizationUnit)
	}
	for kind, id := range map[string]string{"sign-in flow": ts.authFlowID, "sign-out flow": ts.signOutFlowID} {
		if id != "" {
			ts.logCleanup(kind, id, testutils.DeleteFlow)
		}
	}
	if ts.userTypeID != "" {
		ts.logCleanup("user type", ts.userTypeID, testutils.DeleteUserType)
	}
	if testOUID != "" {
		ts.logCleanup("organization unit", testOUID, testutils.DeleteOrganizationUnit)
	}
}

// logCleanup deletes a fixture, logging rather than failing when the delete fails.
func (ts *SessionAPITestSuite) logCleanup(kind, id string, deleteFn func(string) error) {
	if err := deleteFn(id); err != nil {
		ts.T().Logf("Failed to delete %s %s: %v", kind, id, err)
	}
}

// createApplication creates an application on the suite's flows, in the suite's organization unit.
func (ts *SessionAPITestSuite) createApplication(name, cID, cSecret string, grantTypes []string) string {
	appID, err := testutils.CreateApplication(testutils.Application{
		Name:             name,
		Description:      "Application for session management API integration tests",
		OUID:             testOUID,
		AuthFlowID:       ts.authFlowID,
		SignOutFlowID:    ts.signOutFlowID,
		AllowedUserTypes: []string{testUserType.Handle},
		InboundAuthConfig: []map[string]interface{}{{
			"type": "oauth2",
			"config": map[string]interface{}{
				"clientId":                cID,
				"clientSecret":            cSecret,
				"redirectUris":            []string{redirectURI},
				"postLogoutRedirectUris":  []string{postLogoutRedirectURI},
				"grantTypes":              grantTypes,
				"responseTypes":           []string{"code"},
				"tokenEndpointAuthMethod": "client_secret_basic",
				"scopes":                  []string{"openid"},
			},
		}},
	})
	ts.Require().NoError(err, "Failed to create application %s", name)
	return appID
}

// createUser creates a user in the suite's organization unit, deleted when the suite ends.
func (ts *SessionAPITestSuite) createUser(username string) string {
	userID, err := testutils.CreateUser(testutils.User{
		OUID: testOUID,
		Type: testUserType.Handle,
		Attributes: json.RawMessage(fmt.Sprintf(`{"username": %q, "password": %q, "email": %q}`,
			username, testPassword, username+"@example.com")),
	})
	ts.Require().NoError(err, "Failed to create user %s", username)
	ts.userIDs = append(ts.userIDs, userID)
	return userID
}

// shareUserInto shares the user into the organization unit.
func (ts *SessionAPITestSuite) shareUserInto(userID, ouID string) {
	body := fmt.Sprintf(`{"childUnits":{"mode":"selected","units":[{"ouId":%q,"reach":"unit"}]}}`, ouID)
	req, err := http.NewRequest(http.MethodPost, testutils.TestServerURL+"/users/"+userID+"/sharing-policies",
		strings.NewReader(body))
	ts.Require().NoError(err)
	req.Header.Set("Content-Type", "application/json")
	resp, err := testutils.GetHTTPClient().Do(req)
	ts.Require().NoError(err)
	defer func() { _ = resp.Body.Close() }()
	raw, _ := io.ReadAll(resp.Body)
	ts.Require().Equal(http.StatusCreated, resp.StatusCode, "share the user: %s", string(raw))
}

// newSessionClient returns a browser-like client: a cookie jar carries the SSO cookie across requests, and
// redirects are not followed.
func (ts *SessionAPITestSuite) newSessionClient() *http.Client {
	client, err := testutils.NewSessionClient()
	ts.Require().NoError(err, "Failed to create the cookie jar")
	return client
}

// getSessions calls the session management API with client and decodes a 200 response into out.
func (ts *SessionAPITestSuite) getSessions(client *http.Client, path string, out interface{}) (int, string) {
	ts.T().Helper()
	status, raw, err := testutils.GetSessions(client, path, out)
	ts.Require().NoError(err)
	return status, raw
}

// authorize starts an authorization code flow as the client and returns the authId and executionId.
func (ts *SessionAPITestSuite) authorize(client *http.Client, cID, scope, state string) (string, string) {
	params := url.Values{}
	params.Set("client_id", cID)
	params.Set("redirect_uri", redirectURI)
	params.Set("response_type", "code")
	params.Set("scope", scope)
	params.Set("state", state)
	authID, executionID, err := testutils.StartAuthorizationWithSession(client, params)
	ts.Require().NoError(err, "authorize request failed")
	return authID, executionID
}

// flowExecute posts a step to /flow/execute with the session client and returns the next step.
func (ts *SessionAPITestSuite) flowExecute(client *http.Client, body map[string]interface{}) *testutils.FlowStep {
	status, respBody, err := testutils.ExecuteFlowRaw(client, "", body)
	ts.Require().NoError(err, "flow execute request failed")
	ts.Require().Equal(http.StatusOK, status, "flow execute failed: %s", string(respBody))
	var step testutils.FlowStep
	ts.Require().NoError(json.Unmarshal(respBody, &step), "failed to decode the flow step")
	return &step
}

// signIn runs a first sign-in as the suite's application, prompting for the user's credentials, and returns
// the issued tokens.
func (ts *SessionAPITestSuite) signIn(client *http.Client, username, scope, state string) *testutils.TokenResponse {
	authID, executionID := ts.authorize(client, clientID, scope, state)
	initial := ts.flowExecute(client, map[string]interface{}{"executionId": executionID})
	ts.Require().NotEqual("COMPLETE", initial.FlowStatus, "a first sign-in prompts for credentials")

	step := ts.flowExecute(client, map[string]interface{}{
		"executionId":    executionID,
		"inputs":         map[string]string{"username": username, "password": testPassword},
		"action":         "action_001",
		"challengeToken": initial.ChallengeToken,
	})
	ts.Require().Equal("COMPLETE", step.FlowStatus, "the credential sign-in should complete")
	sessionData := make([]testutils.FlowSessionData, 0, len(initial.SessionData)+len(step.SessionData))
	for _, issued := range append(initial.SessionData, step.SessionData...) {
		sessionData = append(sessionData, issued.FlowSessionData)
	}

	authzResponse, err := testutils.CompleteAuthorizationWithSessionData(client, authID, step.Assertion, sessionData)
	ts.Require().NoError(err, "the authorize callback failed")
	code, err := testutils.ExtractAuthorizationCode(authzResponse.RedirectURI)
	ts.Require().NoError(err, "failed to extract the authorization code")
	return ts.exchangeCode(client, code)
}

// exchangeCode swaps an authorization code for the suite application's tokens.
func (ts *SessionAPITestSuite) exchangeCode(client *http.Client, code string) *testutils.TokenResponse {
	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", redirectURI)
	status, raw := ts.tokenRequest(client, "/oauth2/token", clientID, clientSecret, form)
	ts.Require().Equal(http.StatusOK, status, "the code exchange failed: %s", raw)
	var token testutils.TokenResponse
	ts.Require().NoError(json.Unmarshal([]byte(raw), &token), "failed to decode the token response")
	return &token
}

// exchangeDeviceSecret exchanges a device secret at the token endpoint at path as the client, signing the user
// in to that application over the session the secret carries, and returns the access token.
func (ts *SessionAPITestSuite) exchangeDeviceSecret(path, cID, cSecret, deviceSecret string) string {
	ts.Require().NotEmpty(deviceSecret, "the first sign-in should return a device secret")
	form := url.Values{}
	form.Set("grant_type", tokenExchangeGrant)
	form.Set("subject_token", deviceSecret)
	form.Set("subject_token_type", jwtTokenType)
	form.Set("scope", "openid")
	status, raw := ts.tokenRequest(testutils.GetRawHTTPClient(), path, cID, cSecret, form)
	ts.Require().Equal(http.StatusOK, status, "the exchange at %s failed: %s", path, raw)
	var token testutils.TokenResponse
	ts.Require().NoError(json.Unmarshal([]byte(raw), &token), "failed to decode the token response")
	ts.Require().NotEmpty(token.AccessToken, "the exchange should issue an access token")
	return token.AccessToken
}

// tokenRequest posts a form to the token endpoint at path as the client and returns the status and body.
func (ts *SessionAPITestSuite) tokenRequest(client *http.Client, path, cID, cSecret string,
	form url.Values) (int, string) {
	req, err := http.NewRequest(http.MethodPost, testutils.TestServerURL+path, strings.NewReader(form.Encode()))
	ts.Require().NoError(err)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.SetBasicAuth(cID, cSecret)
	resp, err := client.Do(req)
	ts.Require().NoError(err, "token request failed")
	defer func() { _ = resp.Body.Close() }()
	raw, _ := io.ReadAll(resp.Body)
	return resp.StatusCode, string(raw)
}

// ssoSatisfies reports whether an authorize as the client completes from the browser's SSO session alone.
func (ts *SessionAPITestSuite) ssoSatisfies(client *http.Client, cID, state string) bool {
	_, executionID := ts.authorize(client, cID, "openid", state)
	return ts.flowExecute(client, map[string]interface{}{"executionId": executionID}).FlowStatus == "COMPLETE"
}

// signOut runs the RP-initiated sign-out for the session behind the ID token.
func (ts *SessionAPITestSuite) signOut(client *http.Client, idToken, state string) {
	form := url.Values{}
	form.Set("id_token_hint", idToken)
	form.Set("post_logout_redirect_uri", postLogoutRedirectURI)
	form.Set("state", state)
	req, err := http.NewRequest(http.MethodPost, testutils.TestServerURL+"/oauth2/logout",
		strings.NewReader(form.Encode()))
	ts.Require().NoError(err)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := client.Do(req)
	ts.Require().NoError(err, "logout request failed")
	defer func() { _ = resp.Body.Close() }()
	ts.Require().Equal(http.StatusFound, resp.StatusCode, "logout should redirect to the sign-out page")

	location, err := url.Parse(resp.Header.Get("Location"))
	ts.Require().NoError(err, "failed to parse the sign-out redirect")
	step := ts.flowExecute(client, map[string]interface{}{"executionId": location.Query().Get("executionId")})
	ts.Require().Equal("COMPLETE", step.FlowStatus, "the sign-out flow should complete")
}

// tokenClaim returns a string claim of a token.
func (ts *SessionAPITestSuite) tokenClaim(token, claim string) string {
	claims, err := testutils.DecodeJWT(token)
	ts.Require().NoError(err, "decode the token")
	if claim == "ouId" {
		return claims.OUID
	}
	value, _ := claims.Additional[claim].(string)
	return value
}

// participantOUs returns the organization unit each participant of the session was recorded under, keyed by
// the token family the participant holds.
func (ts *SessionAPITestSuite) participantOUs(sessionID string) map[string]string {
	out, err := testutils.QueryRuntimeDB(fmt.Sprintf(
		`SELECT COALESCE(TFID, '') || '|' || OU_ID FROM "SESSION_PARTICIPANT" WHERE SESSION_ID = '%s';`, sessionID))
	ts.Require().NoError(err, "read the session's participants")
	ous := make(map[string]string)
	for _, row := range strings.Split(out, "\n") {
		if tfid, ouID, ok := strings.Cut(row, "|"); ok {
			ous[tfid] = ouID
		}
	}
	return ous
}
