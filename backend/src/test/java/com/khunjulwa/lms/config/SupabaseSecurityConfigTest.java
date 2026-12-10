package com.khunjulwa.lms.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.util.Date;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class SupabaseSecurityConfigTest {

    @Test
    void acceptsSupabaseEs256Tokens() throws Exception {
        String issuer = "https://example.supabase.co/auth/v1";
        String jwkSetUri = issuer + "/.well-known/jwks.json";

        KeyPairGenerator keyPairGenerator = KeyPairGenerator.getInstance("EC");
        keyPairGenerator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair keyPair = keyPairGenerator.generateKeyPair();
        ECKey publicJwk = new ECKey(
                Curve.P_256,
                (ECPublicKey) keyPair.getPublic(),
                null,
                null,
                JWSAlgorithm.ES256,
                "supabase-test-key",
                null,
                null,
                null,
                null,
                null
        );

        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(restTemplate).build();
        server.expect(requestTo(jwkSetUri))
                .andRespond(withSuccess(new JWKSet(publicJwk).toString(), MediaType.APPLICATION_JSON));

        JwtDecoder decoder = SupabaseSecurityConfig.createJwtDecoder(
                "https://example.supabase.co",
                restTemplate
        );

        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer(issuer)
                .subject("fd658c85-c9b1-408e-be04-ef9c68731a5c")
                .audience("authenticated")
                .issueTime(new Date())
                .expirationTime(new Date(System.currentTimeMillis() + 60_000))
                .build();
        SignedJWT token = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.ES256)
                        .keyID(publicJwk.getKeyID())
                        .build(),
                claims
        );
        token.sign(new ECDSASigner((ECPrivateKey) keyPair.getPrivate()));

        Jwt decoded = decoder.decode(token.serialize());

        assertEquals("authenticated", decoded.getAudience().get(0));
        assertEquals(issuer, decoded.getIssuer().toString());
        server.verify();
    }
}
