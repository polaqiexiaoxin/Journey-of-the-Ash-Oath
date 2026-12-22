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

/** 可选云存档：GET/POST /api/save（nickname + save JSON 字符串）；不接入时本地 localStorage 存档完整可用。 */
@WebServlet("/api/save")
public class SaveServlet extends HttpServlet {
  @Override
  protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    resp.setContentType("application/json;charset=UTF-8");
    String nick = req.getParameter("nickname");
    if (nick == null || nick.trim().isEmpty()) { resp.getWriter().write("{\"ok\":false,\"error\":\"缺少 nickname\"}"); return; }
    try (Connection c = Db.open(getServletContext());
         PreparedStatement ps = c.prepareStatement("SELECT save_json FROM cloud_save WHERE nickname=?")) {
      ps.setString(1, nick.trim());
      try (ResultSet rs = ps.executeQuery()) {
        if (rs.next()) {
          String save = rs.getString("save_json");
          JsonObject o = JsonParser.parseString(save).getAsJsonObject();
          resp.getWriter().write("{\"ok\":true,\"save\":" + o.toString() + "}");
        } else resp.getWriter().write("{\"ok\":true,\"save\":null}");
      }
    } catch (Exception e) {
      resp.setStatus(500); resp.getWriter().write("{\"ok\":false,\"error\":\"读取失败\"}");
    }
  }

  @Override
  protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
    req.setCharacterEncoding("UTF-8");
    resp.setContentType("application/json;charset=UTF-8");
    try {
      StringBuilder sb = new StringBuilder();
      try (BufferedReader r = req.getReader()) { String line; while ((line = r.readLine()) != null) sb.append(line); }
      JsonObject o = JsonParser.parseString(sb.toString()).getAsJsonObject();
      String nick = o.has("nickname") ? o.get("nickname").getAsString().trim() : "";
      if (nick.isEmpty() || nick.length() > 32) { resp.setStatus(400); resp.getWriter().write("{\"ok\":false,\"error\":\"昵称非法\"}"); return; }
      String save = o.has("save") ? o.get("save").toString() : "";
      if (save.length() > 200000) { resp.setStatus(413); resp.getWriter().write("{\"ok\":false,\"error\":\"存档过大\"}"); return; }
      try (Connection c = Db.open(getServletContext());
           PreparedStatement ps = c.prepareStatement("INSERT INTO cloud_save(nickname,save_json) VALUES(?,?) ON DUPLICATE KEY UPDATE save_json=VALUES(save_json)")) {
        ps.setString(1, nick); ps.setString(2, save);
        ps.executeUpdate();
      }
      resp.getWriter().write("{\"ok\":true}");
    } catch (Exception e) {
      resp.setStatus(400); resp.getWriter().write("{\"ok\":false,\"error\":\"上传失败\"}");
    }
  }
}