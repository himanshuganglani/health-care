import { ServiceUnavailableException } from "@nestjs/common";

export interface EmailDeliveryResult {
  status: "DEMO_ONLY" | "CONFIRMED";
  provider: string;
  demoOtp?: string;
}

export async function sendEmail(email: string, subject: string, text: string, demoOtp?: string): Promise<EmailDeliveryResult> {
  if (process.env.DEMO_EMAIL_INBOX === "true") {
    return { status: "DEMO_ONLY", provider: "demo-email", ...(demoOtp ? { demoOtp } : {}) };
  }

  const providerUrl = process.env.EMAIL_PROVIDER_URL;
  const providerApiKey = process.env.EMAIL_PROVIDER_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!providerUrl || !providerApiKey || !from) {
    throw new ServiceUnavailableException("Email delivery is not configured");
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
    throw new ServiceUnavailableException("Email provider did not confirm delivery");
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new ServiceUnavailableException("Email provider returned an invalid delivery response");
  }
  if (!result || typeof result !== "object" || !("accepted" in result) || result.accepted !== true) {
    throw new ServiceUnavailableException("Email provider did not confirm delivery");
  }
  return { status: "CONFIRMED", provider: "configured-email-provider" };
}

export async function sendLoginOtp(email: string, otp: string): Promise<EmailDeliveryResult> {
  return sendEmail(email, "Your SehatLink sign-in code", `Your sign-in code is ${otp}. It expires in five minutes.`, otp);
}
