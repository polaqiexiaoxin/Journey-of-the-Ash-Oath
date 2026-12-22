package com.emberoath;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.IOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

/**
 * GET  /api/daily?date=YYYY-MM-DD  返回当日挑战种子与固定进阶（与前端 rules.dailySeed 同算法：FNV-1a / 100000 + h % 900000）
 * POST /api/save   {nickname, save}  写入存档 JSON（字符串）
 * GET  /api/save?nickname=xxx        读取存档
 */
@WebServlet("/api/daily")
public class DailyServlet extends HttpServlet {
  @Override
  protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    resp.setContentType("application/json;charset=UTF-8");
    String date = req.getParameter("date");
    if (date == null || !date.matches("\\d{4}-\\d{2}-\\d{2}")) {
      java.time.LocalDate now = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai"));
      date = now.toString();
    }
    String seedStr = "ember-oath:" + date;
    int h = 0x811c9dc5;
    for (int i = 0; i < seedStr.length(); i++) { h ^= seedStr.charAt(i); h = (h * 0x01000193); }
    long seed = 100000 + ((h & 0xffffffffL) % 900000);
    resp.getWriter().write("{\"ok\":true,\"date\":\"" + date + "\",\"seed\":" + seed + ",\"ascension\":3,\"charId\":\"knight\"}");
  }
}