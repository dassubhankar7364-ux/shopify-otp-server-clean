// -------------------- REQUIRED PACKAGES --------------------
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const axios = require("axios");

require("dotenv").config();

const app = express();
app.use(cors());
app.use(bodyParser.json());

// -------------------- ENV VARIABLES --------------------
const FAST2SMS_API_KEY = process.env.FAST2SMS_API_KEY;
const SHOP_DOMAIN = process.env.SHOP_DOMAIN; // culture-crispy.myshopify.com
const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ACCESS_TOKEN;
const API_VERSION = "2024-10";

// -------------------- STORES --------------------
const otpStore = {};
const userStore = {};

function normalizePhone(p) {
  return p.replace(/^\+91/, "").trim();
}

// ---------------- ROUTE TEST ----------------
app.get("/", (req, res) => {
  res.send("OTP Server Running ✔️");
});

// -------------------- SEND OTP --------------------
app.post("/send-otp", async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) return res.json({ success: false, message: "Phone required" });

    const clean = normalizePhone(phone);
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    otpStore[clean] = { otp, expiresAt: Date.now() + 3 * 60 * 1000 };

    console.log(`📨 OTP for ${clean} = ${otp}`);

    const payload = {
      route: "otp",
      variables_values: otp,
      numbers: clean,
    };

    const headers = { authorization: FAST2SMS_API_KEY };

    const r = await axios.post("https://www.fast2sms.com/dev/bulkV2", payload, {
      headers,
    });

    if (r.data.return === true)
      return res.json({ success: true, message: "OTP sent successfully" });

    return res.json({ success: false, message: "SMS sending failed" });
  } catch (err) {
    return res.json({ success: false, message: "Internal SMS error" });
  }
});

// -------------------- VERIFY OTP --------------------
app.post("/verify-otp", (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const otpInput = req.body.otp;

  const stored = otpStore[phone];
  if (!stored) return res.json({ success: false, message: "OTP expired" });

  if (Date.now() > stored.expiresAt)
    return res.json({ success: false, message: "OTP expired" });

  if (stored.otp !== otpInput)
    return res.json({ success: false, message: "Wrong OTP" });

  delete otpStore[phone];

  const isNewUser = !userStore[phone];
  userStore[phone] = true;

  return res.json({
    success: true,
    isNewUser,
    message: isNewUser ? "New user verified" : "Login successful",
  });
});

// ----------------------------------------------------------
// ⭐⭐⭐ SHOPIFY AFTER OTP → AUTO LOGIN ⭐⭐⭐
// ----------------------------------------------------------
app.post("/after-otp", async (req, res) => {
  try {
    const { phone, name, email } = req.body;

    const clean = normalizePhone(phone);
    const userEmail = email || `${clean}@noemail.local`;
    const tempPass = "A" + Math.random().toString(36).slice(2, 9) + "!";

    // 1️⃣ SEARCH CUSTOMER
    const searchURL = `https://${SHOP_DOMAIN}/admin/api/${API_VERSION}/customers/search.json?query=phone:${clean}`;

    const searchRes = await axios.get(searchURL, {
      headers: { "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN },
    });

    let customer = searchRes.data.customers[0];

    // 2️⃣ CREATE IF NOT EXIST
    if (!customer) {
      const createURL = `https://${SHOP_DOMAIN}/admin/api/${API_VERSION}/customers.json`;

      const newRes = await axios.post(
        createURL,
        {
          customer: {
            first_name: name || "User",
            email: userEmail,
            phone: clean,
            password: tempPass,
            verified_email: true,
          },
        },
        {
          headers: { "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN },
        }
      );

      customer = newRes.data.customer;
    } else {
      // 3️⃣ UPDATE PASSWORD
      const updateURL = `https://${SHOP_DOMAIN}/admin/api/${API_VERSION}/customers/${customer.id}.json`;

      await axios.put(
        updateURL,
        {
          customer: {
            id: customer.id,
            password: tempPass,
          },
        },
        {
          headers: { "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN },
        }
      );
    }

    // 4️⃣ RETURN AUTO LOGIN HTML → SHOPIFY COOKIE SET
    const html = `
      <form id="f" method="POST" action="https://${SHOP_DOMAIN}/account/login">
        <input type="hidden" name="form_type" value="customer_login" />
        <input type="hidden" name="customer[email]" value="${userEmail}" />
        <input type="hidden" name="customer[password]" value="${tempPass}" />
      </form>
      <script>document.getElementById("f").submit();</script>
    `;

    res.send(html);
  } catch (err) {
    console.log("AUTO LOGIN ERROR:", err.response?.data || err.message);
    res.status(500).send("Auto login failed");
  }
});

// -------------------- START SERVER --------------------
const PORT = process.env.PORT || 6000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
