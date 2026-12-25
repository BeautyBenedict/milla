import app from "./app.js";
import { NETWORK, PORT } from "../shared/env.js";

app.listen(PORT, () => {
  console.log(`Milla server on http://localhost:${PORT}  network=${NETWORK}`);
  console.log(`Seller: ${process.env.SELLER_ADDRESS}`);
  console.log(`Dashboard: http://localhost:${PORT}/`);
});
