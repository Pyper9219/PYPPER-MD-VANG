// reportHelper.js - Helper module for report command
// Provides utility functions for generating and formatting reports

const fs = require('fs');
const path = require('path');

/**
 * Format a report message for WhatsApp
 * @param {Object} data - Report data
 * @returns {string} Formatted report text
 */
function formatReport(data) {
  const lines = [
    `╭───「 *REPORT* 」───`,
    `│`,
    `│  *Type:* ${data.type || 'General'}`,
    `│  *User:* ${data.user || 'Unknown'}`,
    `│  *Time:* ${new Date().toLocaleString()}`,
    `│`,
    `│  *Details:*`,
    `│  ${data.details || 'No details provided'}`,
    `│`,
    `╰───────────────`,
  ];
  return lines.join('\n');
}

/**
 * Save a report to storage
 * @param {Object} report - Report object to save
 * @returns {boolean} Success status
 */
function saveReport(report) {
  try {
    const reportDir = path.join(__dirname, '..', 'data', 'reports');
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }
    const fileName = `report_${Date.now()}.json`;
    fs.writeFileSync(path.join(reportDir, fileName), JSON.stringify(report, null, 2));
    return true;
  } catch (error) {
    console.error('[reportHelper] Failed to save report:', error.message);
    return false;
  }
}

/**
 * Get recent reports
 * @param {number} limit - Maximum number of reports to return
 * @returns {Array} Array of report objects
 */
function getRecentReports(limit = 10) {
  try {
    const reportDir = path.join(__dirname, '..', 'data', 'reports');
    if (!fs.existsSync(reportDir)) {
      return [];
    }
    const files = fs.readdirSync(reportDir).filter(f => f.endsWith('.json'));
    const reports = files
      .map(f => {
        try {
          return JSON.parse(fs.readFileSync(path.join(reportDir, f), 'utf8'));
        } catch (e) {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, limit);
    return reports;
  } catch (error) {
    console.error('[reportHelper] Failed to get reports:', error.message);
    return [];
  }
}

module.exports = {
  formatReport,
  saveReport,
  getRecentReports,
};