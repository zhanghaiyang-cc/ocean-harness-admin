import React from "react";
import ReactDOM from "react-dom/client";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import "antd/dist/reset.css";
import "./styles.css";
import App from "./App";

const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: "#1677ff",
          colorInfo: "#1677ff",
          colorText: "#0f172a",
          colorTextSecondary: "#475569",
          colorBorder: "#dbe6f3",
          colorBorderSecondary: "#e6eef8",
          colorBgLayout: "#f3f6fb",
          colorBgContainer: "#ffffff",
          borderRadius: 10,
          borderRadiusLG: 16,
          borderRadiusSM: 8,
          controlHeight: 36,
          controlHeightLG: 42,
          controlHeightSM: 30,
          fontSize: 14,
          fontFamily: FONT_FAMILY,
          boxShadow: "0 10px 30px rgba(15, 40, 80, 0.06)",
        },
        components: {
          Layout: {
            headerBg: "#ffffff",
            siderBg: "#081826",
            bodyBg: "#f3f6fb",
          },
          Menu: {
            darkItemBg: "transparent",
            darkItemColor: "rgba(226, 240, 255, 0.72)",
            darkItemHoverColor: "#ffffff",
            darkItemSelectedBg: "rgba(34, 211, 238, 0.16)",
            darkItemSelectedColor: "#ffffff",
            itemBorderRadius: 10,
            itemHeight: 44,
          },
          Table: {
            headerBg: "#f8fafc",
            headerColor: "#475569",
            rowHoverBg: "#f2f8ff",
            borderColor: "#eef2f7",
            headerSplitColor: "transparent",
          },
          Card: {
            headerFontSize: 15,
          },
          Tabs: {
            inkBarColor: "#1677ff",
            itemSelectedColor: "#1677ff",
            titleFontSize: 14,
          },
        },
      }}
    >
      <App />
    </ConfigProvider>
  </React.StrictMode>,
);
