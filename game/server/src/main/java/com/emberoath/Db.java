package com.emberoath;

import javax.servlet.ServletContext;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;

/** 极简 JDBC 连接工厂：优先读 ServletContext 参数（dbUrl/dbUser/dbPass），其次读环境变量。 */
public final class Db {
  private Db() {}

  private static String env(String key, String def) {
    String v = System.getenv(key);
    return (v == null || v.isEmpty()) ? def : v;
  }

  public static Connection open(ServletContext ctx) throws SQLException {
    String url = ctx != null && ctx.getInitParameter("dbUrl") != null ? ctx.getInitParameter("dbUrl")
        : env("EO_DB_URL", "jdbc:mysql://localhost:3306/ember_oath?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false");
    String user = ctx != null && ctx.getInitParameter("dbUser") != null ? ctx.getInitParameter("dbUser") : env("EO_DB_USER", "root");
    String pass = ctx != null && ctx.getInitParameter("dbPass") != null ? ctx.getInitParameter("dbPass") : env("EO_DB_PASS", "root");
    try { Class.forName("com.mysql.cj.jdbc.Driver"); } catch (ClassNotFoundException e) { throw new SQLException("缺少 MySQL 驱动", e); }
    return DriverManager.getConnection(url, user, pass);
  }
}