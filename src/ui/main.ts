import { createApp } from "vue";
import App from "./App.vue";

// Self-hosted fonts (replaces Google Fonts CDN)
import "@fontsource/cinzel/400.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/crimson-pro/300.css";
import "@fontsource/crimson-pro/400.css";
import "@fontsource/crimson-pro/600.css";
import "@fontsource/crimson-pro/300-italic.css";
import "@fontsource/crimson-pro/400-italic.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";

import "./style.css";

createApp(App).mount("#app");
