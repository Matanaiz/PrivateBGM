package com.privatebgm.config;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.privatebgm.user.entity.UserEntity;
import com.privatebgm.user.mapper.UserMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class AppInitializer implements ApplicationRunner {
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final String ownerUsername;
    private final String ownerPassword;

    public AppInitializer(UserMapper userMapper, PasswordEncoder passwordEncoder,
                          @Value("${app.owner.username}") String ownerUsername,
                          @Value("${app.owner.password:}") String ownerPassword) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.ownerUsername = ownerUsername;
        this.ownerPassword = ownerPassword;
    }

    @Override
    public void run(ApplicationArguments args) {
        Long count = userMapper.selectCount(new LambdaQueryWrapper<UserEntity>()
                .eq(UserEntity::getUsername, ownerUsername));
        if (count != null && count > 0) {
            return;
        }
        UserEntity user = new UserEntity();
        user.setUsername(ownerUsername);
        // 本地免登录模式不需要知道该随机密码；启用认证前通过 OWNER_PASSWORD 初始化新用户。
        String initialPassword = ownerPassword.isBlank() ? UUID.randomUUID().toString() : ownerPassword;
        user.setPasswordHash(passwordEncoder.encode(initialPassword));
        userMapper.insert(user);
    }
}
