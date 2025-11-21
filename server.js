// server.js (simple OTP backend)

const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(bodyParser.json());

// 🔹 ডেমো ডাটাবেস হিসেবে in-memory store (server রিস্টার্ট করলে reset হবে)
const otpStore = {};      // { phone: "123456" }
const userStore = {};     // { phone: true }  // আগে লগইন করেছে কিনা ধরে রাখবো

// ✅ Test route
app.get("/", (req, res) => {
  res.send("OTP server running ✅");
});

// ✅ Send OTP route
app.post("/send-otp", (req, res) => {
  const { phone } = req.body;

  if (!phone) {
    return res.json({ success: false, message: "Phone number required" });
  }

  // র‍্যান্ডম 6 digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  // store in memory
  otpStore[phone] = otp;

  console.log(`📨 OTP for ${phone}: ${otp}`);

  return res.json({
    success: true,
    message: "OTP sent successfully",
  });
});

// ✅ Verify OTP route
app.post("/verify-otp", (req, res) => {
  const { phone, otp } = req.body;

  if (!phone || !otp) {
    return res.json({
      success: false,
      message: "Phone & OTP both are required",
    });
  }

  const savedOtp = otpStore[phone];

  if (!savedOtp) {
    return res.json({
      success: false,
      message: "OTP expired or not found, please resend",
    });
  }

  if (savedOtp !== otp) {
    return res.json({
      success: false,
      message: "Wrong OTP, please input correct OTP",
    });
  }

  // ✅ OTP ঠিক – এখন user new না old, সেটা ঠিক করবো
  let isNewUser = false;

  if (!userStore[phone]) {
    // আগে কখনো লগইন করে নি → নতুন ইউজার
    isNewUser = true;
    userStore[phone] = true;
  } else {
    isNewUser = false;
  }

  // OTP use হয়ে গেছে, মুছে দিচ্ছি
  delete otpStore[phone];

  return res.json({
    success: true,
    message: isNewUser
      ? "Login successful. New user detected."
      : "Login successful. Welcome back.",
    isNewUser, // 👉 ফ্রন্টএন্ড এটা দেখে redirect করবে
  });
});




const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
});
