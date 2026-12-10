package com.khunjulwa.lms.config;

import java.io.IOException;
import java.util.Map;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.client.RestOperations;
import org.springframework.web.client.RestTemplate;

@Configuration
@Profile("!test")
public class SupabaseSecurityConfig {

    @Bean
    JwtDecoder supabaseJwtDecoder(@Value("${SUPABASE_URL}") String supabaseUrl) {
        return createJwtDecoder(supabaseUrl, new RestTemplate());
    }

    static JwtDecoder createJwtDecoder(String supabaseUrl, RestOperations restOperations) {
        String issuer = supabaseUrl + "/auth/v1";
        NimbusJwtDecoder decoder = NimbusJwtDecoder
                .withJwkSetUri(issuer + "/.well-known/jwks.json")
                .restOperations(restOperations)
                .jwsAlgorithm(SignatureAlgorithm.ES256)
                .build();
        OAuth2TokenValidator<Jwt> audienceValidator = jwt -> jwt.getAudience().contains("authenticated")
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(
                        new OAuth2Error("invalid_token", "The token audience is not authorized.", null)
                );
        decoder.setJwtValidator(new org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer),
                audienceValidator
        ));
        return decoder;
    }

    @Bean
    SecurityFilterChain apiSecurityFilterChain(
            HttpSecurity http,
            SupabaseRlsContextFilter supabaseRlsContextFilter
    ) throws Exception {
        return http
                .securityMatcher("/api/**")
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/api/health").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()))
                .addFilterAfter(supabaseRlsContextFilter, BearerTokenAuthenticationFilter.class)
                .build();
    }

    @Bean
    CorsConfigurationSource apiCorsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(java.util.List.of("*"));
        configuration.setAllowedMethods(java.util.List.of("GET", "POST", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(java.util.List.of("Authorization", "Content-Type", "Accept"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }

    @Bean
    SupabaseRlsContextFilter supabaseRlsContextFilter(
            JdbcTemplate jdbcTemplate,
            PlatformTransactionManager transactionManager,
            ObjectMapper objectMapper
    ) {
        return new SupabaseRlsContextFilter(jdbcTemplate, transactionManager, objectMapper);
    }

    @Bean
    FilterRegistrationBean<SupabaseRlsContextFilter> disableContainerRegistration(
            SupabaseRlsContextFilter filter
    ) {
        FilterRegistrationBean<SupabaseRlsContextFilter> registration = new FilterRegistrationBean<>(filter);
        registration.setEnabled(false);
        return registration;
    }

    static final class SupabaseRlsContextFilter extends OncePerRequestFilter {

        private static final Logger LOGGER = LoggerFactory.getLogger(SupabaseRlsContextFilter.class);
        private final JdbcTemplate jdbcTemplate;
        private final TransactionTemplate transactionTemplate;
        private final ObjectMapper objectMapper;

        SupabaseRlsContextFilter(
                JdbcTemplate jdbcTemplate,
                PlatformTransactionManager transactionManager,
                ObjectMapper objectMapper
        ) {
            this.jdbcTemplate = jdbcTemplate;
            this.transactionTemplate = new TransactionTemplate(transactionManager);
            this.transactionTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
            this.objectMapper = objectMapper;
        }

        @Override
        protected void doFilterInternal(
                HttpServletRequest request,
                HttpServletResponse response,
                FilterChain filterChain
        ) throws ServletException, IOException {
            var authentication = org.springframework.security.core.context.SecurityContextHolder
                    .getContext()
                    .getAuthentication();
            if (!(authentication instanceof JwtAuthenticationToken jwtAuthentication)) {
                filterChain.doFilter(request, response);
                return;
            }

            String claims = serializeClaims(jwtAuthentication.getToken().getClaims());
            ContentCachingResponseWrapper bufferedResponse = new ContentCachingResponseWrapper(response);
            try {
                transactionTemplate.executeWithoutResult(transactionStatus -> {
                    jdbcTemplate.execute("set local role authenticated");
                    jdbcTemplate.queryForObject(
                            "select set_config('request.jwt.claims', ?, true)",
                            String.class,
                            claims
                    );
                    jdbcTemplate.queryForObject(
                            "select set_config('request.jwt.claim.sub', ?, true)",
                            String.class,
                            jwtAuthentication.getToken().getSubject()
                    );
                    jdbcTemplate.queryForObject(
                            "select set_config('request.jwt.claim.role', 'authenticated', true)",
                            String.class
                    );
                    try {
                        filterChain.doFilter(request, bufferedResponse);
                        if (bufferedResponse.getStatus() >= HttpServletResponse.SC_BAD_REQUEST) {
                            transactionStatus.setRollbackOnly();
                        }
                    } catch (IOException | ServletException exception) {
                        transactionStatus.setRollbackOnly();
                        throw new ServletFilterException(exception);
                    }
                });
                bufferedResponse.copyBodyToResponse();
            } catch (ServletFilterException exception) {
                bufferedResponse.copyBodyToResponse();
                throw exception.unwrap();
            } catch (org.springframework.transaction.TransactionException exception) {
                bufferedResponse.resetBuffer();
                LOGGER.error("Supabase database transaction failed for {}", request.getRequestURI(), exception);
                response.setHeader(
                        "X-KMS-Database-Error",
                        exception.getMostSpecificCause().getClass().getSimpleName()
                                + ": "
                                + exception.getMostSpecificCause().getMessage()
                );
                response.sendError(HttpServletResponse.SC_INTERNAL_SERVER_ERROR, "The database transaction could not be completed.");
            }
        }

        private String serializeClaims(Map<String, Object> claims) {
            try {
                return objectMapper.writeValueAsString(claims);
            } catch (JsonProcessingException exception) {
                throw new IllegalStateException("Could not establish Supabase row-level security context.", exception);
            }
        }
    }

    private static final class ServletFilterException extends RuntimeException {

        private final Exception servletException;

        private ServletFilterException(Exception servletException) {
            super(servletException);
            this.servletException = servletException;
        }

        private IOException unwrap() throws ServletException {
            if (servletException instanceof IOException ioException) {
                return ioException;
            }
            throw (ServletException) servletException;
        }
    }
}
