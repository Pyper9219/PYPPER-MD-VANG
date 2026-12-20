// report.js - Report command for PYPPER MD
// Allows users to submit reports which are saved locally

const reportHelper = require('../lib/reportHelper');

module.exports = {
  pattern: 'report',
  aliases: ['rep'],
  desc: 'Submit a report to the bot owner',
  run: async ({ sock, jid, msg, args, text, OWNER_NUMBER, OWNER_NAME, BOT_NAME, PREFIX }) => {
    const reportText = args.join(' ');

    if (!reportText) {
      await sock.sendMessage(jid, {
        text: `*Usage:* ${PREFIX}report <your message>\n\nExample: ${PREFIX}report Bug in menu command`,
      }, { quoted: msg });
      return;
    }

    const report = {
      type: 'User Report',
      user: msg.key.participant || jid,
      message: reportText,
      timestamp: Date.now(),
      chat: jid,
    };

    const saved = reportHelper.saveReport(report);

    if (saved) {
      await sock.sendMessage(jid, {
        text: `✅ *Report Submitted*\n\nYour report has been received by ${BOT_NAME}.\n\n*Details:*\n• User: ${report.user}\n• Message: ${report.message}\n• Time: ${new Date(report.timestamp).toLocaleString()}\n\nThe owner will review your report shortly.`,
      }, { quoted: msg });
    } else {
      await sock.sendMessage(jid, {
        text: '❌ Failed to save report. Please try again later.',
      }, { quoted: msg });
    }
  },
};