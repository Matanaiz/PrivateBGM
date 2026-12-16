package com.privatebgm.security;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.privatebgm.common.BusinessException;
import com.privatebgm.user.entity.UserEntity;
import com.privatebgm.user.mapper.UserMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
public class CurrentUserService {
    private final UserMapper userMapper;
    private final String ownerUsername;

    public CurrentUserService(UserMapper userMapper, @Value("${app.owner.username}") String ownerUsername) {
        this.userMapper = userMapper;
        this.ownerUsername = ownerUsername;
    }

    public Long getCurrentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String username = authentication != null && authentication.isAuthenticated()
                && !"anonymousUser".equals(authentication.getPrincipal())
                ? authentication.getName() : ownerUsername;
        UserEntity user = userMapper.selectOne(new LambdaQueryWrapper<UserEntity>()
                .eq(UserEntity::getUsername, username));
        if (user == null) {
            throw new BusinessException(HttpStatus.UNAUTHORIZED, "当前用户不存在");
        }
        return user.getId();
    }
}
