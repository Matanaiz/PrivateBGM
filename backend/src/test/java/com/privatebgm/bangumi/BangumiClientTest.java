package com.privatebgm.bangumi;

import com.privatebgm.common.BusinessException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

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
}
