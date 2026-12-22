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

/**
 * POST /api/run  上传一局战绩（JSON：nickname / charId / result / turns / dmgDealt / maxHit / ascension / seed / dailyDate）
 * GET  /api/run?nickname=xxx  返回该昵称最近 20 局
 * 前端可选调用；失败时游戏本地记录不受影响。
 */
@WebServlet("/api/run")
public class RunServlet extends HttpServlet {
  @Override
  protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    req.setCharacterEncoding("UTF-8");
    resp.setContentType("application/json;charset=UTF-8");
    try {
      StringBuilder sb = new StringBuilder();
      try (BufferedReader r = req.getReader()) { String line; while ((line = r.readLine()) != null) sb.append(line); }
      JsonObject o = JsonParser.parseString(sb.toString()).getAsJsonObject();
      String result = o.has("result") ? o.get("result").getAsString() : "lose";
      if (!"win".equals(result) && !"lose".equals(result)) result = "lose";
      try (Connection c = Db.open(getServletContext());
           PreparedStatement ps = c.prepareStatement(
               "INSERT INTO run_record(nickname,char_id,result,turns,dmg_dealt,max_hit,ascension,seed,daily_date) VALUES(?,?,?,?,?,?,?,?,?)")) {
        ps.setString(1, str(o, "nickname", "匿名"));
        ps.setString(2, str(o, "charId", "knight"));
        ps.setString(3, result);
        ps.setInt(4, Math.max(0, num(o, "turns")));
        ps.setInt(5, Math.max(0, num(o, "dmgDealt")));
        ps.setInt(6, Math.max(0, num(o, "maxHit")));
        ps.setInt(7, Math.max(0, Math.min(5, num(o, "ascension"))));
        ps.setLong(8, Math.max(0, num(o, "seed")));
        String dd = o.has("dailyDate") && !o.get("dailyDate").isJsonNull() ? o.get("dailyDate").getAsString() : null;
        if (dd != null && !dd.matches("\\d{4}-\\d{2}-\\d{2}")) dd = null;
        ps.setString(9, dd);
        ps.executeUpdate();
      }
      resp.getWriter().write("{\"ok\":true}");
    } catch (Exception e) {
      resp.setStatus(400);
      resp.getWriter().write("{\"ok\":false,\"error\":\"上传失败\"}");
    }
  }

  @Override
  protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    resp.setContentType("application/json;charset=UTF-8");
    String nick = req.getParameter("nickname");
    if (nick == null || nick.trim().isEmpty()) { resp.getWriter().write("{\"ok\":false,\"error\":\"缺少 nickname\"}"); return; }
    String sql = "SELECT id,char_id,result,turns,dmg_dealt,max_hit,ascension,seed,daily_date,created_at FROM run_record WHERE nickname=? ORDER BY id DESC LIMIT 20";
    try (Connection c = Db.open(getServletContext()); PreparedStatement ps = c.prepareStatement(sql)) {
      ps.setString(1, nick.trim());
      java.util.List<String> rows = new java.util.ArrayList<>();
      try (java.sql.ResultSet rs = ps.executeQuery()) {
        com.google.gson.Gson g = new com.google.gson.Gson();
        while (rs.next()) {
          java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
          m.put("id", rs.getLong("id")); m.put("charId", rs.getString("char_id")); m.put("result", rs.getString("result"));
          m.put("turns", rs.getInt("turns")); m.put("dmgDealt", rs.getInt("dmg_dealt")); m.put("maxHit", rs.getInt("max_hit"));
          m.put("ascension", rs.getInt("ascension")); m.put("seed", rs.getLong("seed")); m.put("dailyDate", rs.getString("daily_date"));
          m.put("createdAt", String.valueOf(rs.getTimestamp("created_at")));
          rows.add(g.toJson(m));
        }
      }
      resp.getWriter().write("{\"ok\":true,\"items\":[" + String.join(",", rows) + "]}");
    } catch (Exception e) {
      resp.setStatus(500);
      resp.getWriter().write("{\"ok\":false,\"error\":\"查询失败\"}");
    }
  }

  private static String str(JsonObject o, String k, String def) {
    return o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsString() : def;
  }
  private static int num(JsonObject o, String k) {
    try { return o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsInt() : 0; } catch (Exception e) { return 0; }
  }
}