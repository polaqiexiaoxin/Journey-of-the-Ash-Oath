package com.emberoath;

import javax.servlet.annotation.WebServlet;
import javax.servlet.http.HttpServlet;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

/** GET /api/leaderboard?daily=YYYY-MM-DD 或 ?all=1：按最少通关回合返回前 20 名。 */
@WebServlet("/api/leaderboard")
public class LeaderboardServlet extends HttpServlet {
  @Override
  protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    resp.setContentType("application/json;charset=UTF-8");
    String daily = req.getParameter("daily");
    boolean hasDaily = daily != null && daily.matches("\\d{4}-\\d{2}-\\d{2}");
    String sql = hasDaily
        ? "SELECT nickname,char_id,turns,dmg_dealt,max_hit,ascension FROM run_record WHERE result='win' AND daily_date=? ORDER BY turns ASC, dmg_dealt DESC LIMIT 20"
        : "SELECT nickname,char_id,turns,dmg_dealt,max_hit,ascension FROM run_record WHERE result='win' ORDER BY ascension DESC, turns ASC, dmg_dealt DESC LIMIT 20";
    try (Connection c = Db.open(getServletContext()); PreparedStatement ps = c.prepareStatement(sql)) {
      if (hasDaily) ps.setString(1, daily);
      StringBuilder out = new StringBuilder("{\"ok\":true,\"items\":[");
      try (ResultSet rs = ps.executeQuery()) {
        boolean first = true;
        while (rs.next()) {
          if (!first) out.append(',');
          first = false;
          out.append("{\"nickname\":\"").append(esc(rs.getString("nickname")))
             .append("\",\"charId\":\"").append(esc(rs.getString("char_id")))
             .append("\",\"turns\":").append(rs.getInt("turns"))
             .append(",\"dmgDealt\":").append(rs.getInt("dmg_dealt"))
             .append(",\"maxHit\":").append(rs.getInt("max_hit"))
             .append(",\"ascension\":").append(rs.getInt("ascension")).append('}');
        }
      }
      out.append("]}");
      resp.getWriter().write(out.toString());
    } catch (Exception e) {
      resp.setStatus(500);
      resp.getWriter().write("{\"ok\":false,\"error\":\"查询失败\"}");
    }
  }
  private static String esc(String s) {
    return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"").replace("<", "\\u003c");
  }
}