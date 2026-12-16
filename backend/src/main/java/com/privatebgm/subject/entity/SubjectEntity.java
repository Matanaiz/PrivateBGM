package com.privatebgm.subject.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@TableName("subject")
public class SubjectEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long bgmSubjectId;
    private String name;
    private String nameCn;
    private String coverUrl;
    private Integer type;
    private String airDate;
    private Integer epsCount;
    private String summary;
    private BigDecimal ratingScore;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getBgmSubjectId() { return bgmSubjectId; }
    public void setBgmSubjectId(Long bgmSubjectId) { this.bgmSubjectId = bgmSubjectId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getNameCn() { return nameCn; }
    public void setNameCn(String nameCn) { this.nameCn = nameCn; }
    public String getCoverUrl() { return coverUrl; }
    public void setCoverUrl(String coverUrl) { this.coverUrl = coverUrl; }
    public Integer getType() { return type; }
    public void setType(Integer type) { this.type = type; }
    public String getAirDate() { return airDate; }
    public void setAirDate(String airDate) { this.airDate = airDate; }
    public Integer getEpsCount() { return epsCount; }
    public void setEpsCount(Integer epsCount) { this.epsCount = epsCount; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public BigDecimal getRatingScore() { return ratingScore; }
    public void setRatingScore(BigDecimal ratingScore) { this.ratingScore = ratingScore; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
