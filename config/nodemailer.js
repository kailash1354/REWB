import axios from "axios";
import dotenv from "dotenv";
import nodemailer from "nodemailer"; // Added for Mailtrap support

dotenv.config();

/**
 * EMAIL CONFIGURATION
 * * We use Nodemailer with Mailtrap for development/testing.
 * The Brevo REST API implementation is kept below as a fallback for production.
 */

// 1. Mailtrap Transporter (Development / Sandbox)
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "sandbox.smtp.mailtrap.io",
  port: process.env.SMTP_PORT || 2525,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/*
// =========================================================================
// BREVO REST API TRANSPORTER (Production Fallback)
// Bypasses Render's port 587 blocking by using REST instead of SMTP
// =========================================================================

const createBrevoTransporter = () => {
  if (!process.env.BREVO_API_KEY) {
    console.warn('⚠️  Email API configuration incomplete. Missing BREVO_API_KEY.');
  }

  return {
    sendMail: async (mailOptions) => {
      if (!process.env.BREVO_API_KEY) {
        throw new Error('Missing BREVO_API_KEY. Cannot send email.');
      }

      try {
        const payload = {
          sender: { name: 'BuildEstate', email: mailOptions.from },
          to: [{ email: mailOptions.to }],
          subject: mailOptions.subject,
          htmlContent: mailOptions.html
        };

        const response = await axios.post('https://api.brevo.com/v3/smtp/email', payload, {
          headers: {
            'api-key': process.env.BREVO_API_KEY,
            'accept': 'application/json',
            'content-type': 'application/json'
          }
        });

        console.log('✅ Email sent successfully via REST API:', response.data.messageId);
        return response.data;
      } catch (error) {
        console.error('❌ Failed to send email via REST API:', error.response?.data || error.message);
        throw error;
      }
    }
  };
};

const brevoTransporter = createBrevoTransporter();
*/

// Helper function to send emails
export const sendEmail = async (mailOptions) => {
  // Use the nodemailer transporter (Mailtrap)
  return await transporter.sendMail(mailOptions);

  // To switch back to Brevo, comment out the line above and uncomment below:
  // return await brevoTransporter.sendMail(mailOptions);
};

// Health check function
export const checkEmailHealth = async () => {
  try {
    await transporter.verify();
    return {
      status: "healthy",
      message: "Mailtrap email service is operational",
    };
  } catch (error) {
    return { status: "error", message: "Email service configuration failed" };
  }
};

export default transporter;
