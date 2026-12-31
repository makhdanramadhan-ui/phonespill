import { createApp } from "./app.js";
import { lookup } from "./lookup.js";

const port = Number(process.env.PORT ?? 4170);

createApp({ lookup }).listen(port, "127.0.0.1", () => {
  console.log(`PhoneSpill is running at http://localhost:${port}`);
});
