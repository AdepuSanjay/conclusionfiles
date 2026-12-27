import nodemailer from 'nodemailer';

const notificationEmail = 'adepusanjay444@gmail.com';
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: notificationEmail,
    pass: 'hmdmgcteuhxlixul'
  }
});

export function sendPaymentNotification({ studentName, studentEmail, courseTitle, amount, transactionRef, receiptNumber }) {
  return transporter.sendMail({
    from: `Conclusion Files <${notificationEmail}>`,
    to: notificationEmail,
    subject: `Payment submitted: ${courseTitle}`,
    text: [
      'A course payment has been submitted and is awaiting review.',
      '',
      `Student: ${studentName}`,
      `Student email: ${studentEmail}`,
      `Course: ${courseTitle}`,
      `Amount: INR ${Number(amount).toLocaleString('en-IN')}`,
      `UPI transaction reference: ${transactionRef}`,
      `Receipt: ${receiptNumber}`,
      '',
      'Review the payment in the Conclusion Files admin dashboard.'
    ].join('\n')
  });
}
