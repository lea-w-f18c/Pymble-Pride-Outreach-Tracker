import { render } from "preact";
import { App } from "./App";
import "./state/auth"; // connects sign-in state to the API client
import "./state/theme"; // applies the saved theme before the first paint
import "./styles/app.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
render(<App />, root);
