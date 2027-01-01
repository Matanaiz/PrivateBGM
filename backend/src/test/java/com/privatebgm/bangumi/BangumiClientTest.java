package com.privatebgm.bangumi;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.privatebgm.common.BusinessException;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class BangumiClientTest {
    @Test
    void networkFailureAsksUserToEnableVpnAndRetry() {
        BangumiClient client = new BangumiClient(RestClient.builder(),
                "http://127.0.0.1:1", "PrivateBGM-Test", 100, 100);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> client.getSubject(1));

        assertEquals(HttpStatus.BAD_GATEWAY, exception.getStatus());
        assertEquals("Bangumi 连接失败，请开启 VPN 后重试", exception.getMessage());
    }

    @ParameterizedTest
    @ValueSource(strings = {"heat", "score"})
    void seasonUsesDateSearchAndLoadsEveryPage(String sort) throws Exception {
        ObjectMapper json = new ObjectMapper();
        List<String> requests = new CopyOnWriteArrayList<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v0/search/subjects", exchange -> {
            try {
                String query = exchange.getRequestURI().getQuery();
                String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                requests.add(query + "\n" + body);
                int offset = 0;
                for (String parameter : query.split("&")) {
                    if (parameter.startsWith("offset=")) offset = Integer.parseInt(parameter.substring(7));
                }
                List<Map<String, Object>> data = new ArrayList<>();
                for (int id = offset + 1; id <= Math.min(offset + 20, 122); id++) {
                    data.add(Map.of("id", id, "name", "作品 " + id, "name_cn", "作品 " + id,
                            "type", 2, "date", "2027-01-01"));
                }
                byte[] response = json.writeValueAsBytes(Map.of(
                        "total", 122, "limit", 20, "offset", offset, "data", data));
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, response.length);
                exchange.getResponseBody().write(response);
            } finally {
                exchange.close();
            }
        });
        server.start();
        try {
            String baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
            BangumiClient client = new BangumiClient(RestClient.builder(), baseUrl, "PrivateBGM-Test", 1000, 1000);

            List<BangumiModels.Subject> result = client.getSeason(2027, 1, sort);

            assertEquals(122, result.size());
            assertEquals(7, requests.size());
            for (int index = 0; index < requests.size(); index++) {
                assertTrue(requests.get(index).contains("offset=" + (index * 20)));
            }
            assertTrue(requests.get(0).contains(">=2027-01-01"));
            assertTrue(requests.get(0).contains("<2027-04-01"));
            assertTrue(requests.get(0).contains("\"sort\":\"" + sort + "\""));
        } finally {
            server.stop(0);
        }
    }
}
