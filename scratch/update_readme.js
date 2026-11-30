const fs = require('fs');
let content = fs.readFileSync('README.md', 'utf8');

const oldTree = 'complete_setup.sql      # All-in-one idempotent database setup script (Recommended)';
const newTree = 'complete_setup.sql      # All-in-one idempotent database setup script (Recommended)\n│   ├── task6_updates.sql       # Task 6 schema migration (payment fields, index, trigger)';
if (!content.includes('task6_updates.sql')) {
  content = content.replace(oldTree, newTree);
}

const oldScratch = 'test_final_integration.js # Automated 13-point integration test suite';
const newScratch = 'test_task6_logic.js     # Task 6 standalone logic test suite\n    └── test_final_integration.js # Automated 13-point integration test suite';
if (!content.includes('test_task6_logic.js')) {
  content = content.replace(oldScratch, newScratch);
}

const task6Section = `
### 🚀 Task 6 Advanced Enhancements
- **Feature 1: Provider Service Management**: Providers can add new services with custom title, category, description, price, location, skills, image URL, and active status toggle. Providers can edit or activate/deactivate listings at any time from their profile.
- **Feature 2: Real Cart Checkout Workflow**: Multi-item cart checkout collects distinct appointment dates, time windows, and service addresses for each item. Creates authentic individual records in the bookings table via shared insertBookingRecord logic with trigger-enforced prices.
- **Feature 3: Demo Online & Offline Payments**: Seamless choice between Pay now (demo) (simulated instant online gateway marking bookings paid) and Pay after service (cash/UPI upon completion marking bookings unpaid). Providers can mark completed unpaid bookings as paid via "Mark Payment Received".
- **Feature 4: Provider Dashboard Performance Stats**: Header stats on provider bookings dashboard displaying Total Bookings, Pending, Confirmed, Completed, Total Earnings (₹), Unpaid Dues (₹), Provider Rating & Review counts, and Active Listings count with graceful zero-handling.
`;

if (!content.includes('Task 6 Advanced Enhancements')) {
  content = content.replace('### 🌐 Platform Utilities', task6Section.trim() + '\n\n### 🌐 Platform Utilities');
}

fs.writeFileSync('README.md', content, 'utf8');
console.log('README.md successfully updated.');
