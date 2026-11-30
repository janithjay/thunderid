// Copyright 2026 The ThunderID Authors
// SPDX-License-Identifier: Apache-2.0

package ciba

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"time"

	"github.com/thunder-id/thunderid/tests/integration/testutils"
)

// cibaClientUserAgent is the User-Agent the CIBA client sends, distinct from the one the approving device
// sends when it completes the flow.
const cibaClientUserAgent = "ThunderID-Integration/1.0 (CIBA client)"

// cibaSessionPropertiesFor runs a full CIBA request as the given client, sending its backchannel request
// with cibaClientUserAgent, and returns the PROPERTIES of the session the ID token names.
func (ts *CIBATestSuite) cibaSessionPropertiesFor(clientID, clientSecret string) map[string]string {
	form := url.Values{}
	form.Set("login_hint", cibaTestUsername)
	form.Set("scope", "openid")
	status, bcResp := ts.cibaBackchannelAuthorizeFormFrom(form, clientID, clientSecret, cibaClientUserAgent)
	ts.Require().Equal(http.StatusOK, status, "bc-authorize should succeed")

	ts.completeCIBAFlow(bcResp.AuthReqID)

	tokenRes := ts.cibaPollTokenAs(bcResp.AuthReqID, "", clientID, clientSecret)
	if tokenRes.statusCode == http.StatusBadRequest && tokenRes.errorCode == "slow_down" {
		time.Sleep(cibaPollIntervalSeconds * time.Second)
		tokenRes = ts.cibaPollTokenAs(bcResp.AuthReqID, "", clientID, clientSecret)
	}
	ts.Require().Equal(http.StatusOK, tokenRes.statusCode, "AUTHENTICATED request should issue tokens")
	claims, err := testutils.DecodeJWTPayloadMap(tokenRes.idToken)
	ts.Require().NoError(err)
	sid, _ := claims["sid"].(string)
	ts.Require().NotEmpty(sid, "the ID token must name the login's session")

	out, err := testutils.QueryRuntimeDB(fmt.Sprintf(
		`SELECT PROPERTIES FROM "SESSION" WHERE SESSION_ID = '%s';`, sid))
	ts.Require().NoError(err, "failed to read the session properties")
	var properties map[string]string
	ts.Require().NoError(json.Unmarshal([]byte(out), &properties), "PROPERTIES must be one JSON document: %s", out)
	return properties
}

// TestCIBASessionRecordsTheClient verifies a CIBA login's session records the client that sent the
// backchannel request, not the device that approved it, through a flow with a Session node and through one
// without.
func (ts *CIBATestSuite) TestCIBASessionRecordsTheClient() {
	flowID, err := testutils.CreateFlow(testutils.Flow{
		Name:     "CIBA Session Client Test Flow",
		FlowType: "AUTHENTICATION",
		Handle:   "auth_flow_ciba_session_client_test",
		Nodes:    cibaSessionFlowNodes(ts.senderID),
	})
	ts.Require().NoError(err, "Failed to create the CIBA session test flow")
	ts.T().Cleanup(func() { _ = testutils.DeleteFlow(flowID) })
	const clientID, clientSecret = "ciba_test_client_session_client", "ciba_test_secret_session_client"
	appID := ts.createCIBAApp("CIBASessionClientTestApp", clientID, clientSecret,
		[]string{cibaGrantType, "refresh_token"}, flowID)
	ts.T().Cleanup(func() { _ = testutils.DeleteApplication(appID) })

	for name, client := range map[string][2]string{
		"SSO session":    {clientID, clientSecret},
		"direct session": {cibaClientID, cibaClientSecret},
	} {
		ts.Run(name, func() {
			properties := ts.cibaSessionPropertiesFor(client[0], client[1])

			ts.Equal(cibaClientUserAgent, properties["userAgent"], "the session records the CIBA client")
			// The suite trusts no proxy, so the client IP is the address the test connects from.
			ts.Contains([]string{"127.0.0.1", "::1"}, properties["creationIp"])
			ts.Equal(properties["creationIp"], properties["lastActiveIp"])
		})
	}
}
