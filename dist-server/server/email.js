"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendEmail = sendEmail;
exports.sendLoginOtp = sendLoginOtp;
const common_1 = require("@nestjs/common");
async function sendEmail(email, subject, text, demoOtp) {
    if (process.env.DEMO_EMAIL_INBOX === "true") {
        return { status: "DEMO_ONLY", provider: "demo-email", ...(demoOtp ? { demoOtp } : {}) };
    }
    const providerUrl = process.env.EMAIL_PROVIDER_URL;
    const providerApiKey = process.env.EMAIL_PROVIDER_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!providerUrl || !providerApiKey || !from) {
        throw new common_1.ServiceUnavailableException("Email delivery is not configured");
    }
    const response = await fetch(providerUrl, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${providerApiKey}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            from,
            to: email,
            subject,
            text
        })
    });
    if (!response.ok) {
        throw new common_1.ServiceUnavailableException("Email provider did not confirm delivery");
    }
    let result;
    try {
        result = await response.json();
    }
    catch {
        throw new common_1.ServiceUnavailableException("Email provider returned an invalid delivery response");
    }
    if (!result || typeof result !== "object" || !("accepted" in result) || result.accepted !== true) {
        throw new common_1.ServiceUnavailableException("Email provider did not confirm delivery");
    }
    return { status: "CONFIRMED", provider: "configured-email-provider" };
}
async function sendLoginOtp(email, otp) {
    return sendEmail(email, "Your SehatLink sign-in code", `Your sign-in code is ${otp}. It expires in five minutes.`, otp);
}
