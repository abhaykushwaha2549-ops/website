const XLSX = require('xlsx');
const fs = require('fs');

const raw = JSON.parse(fs.readFileSync('reviews_raw.json', 'utf8').replace(/^\uFEFF/, ''));

const rows = raw.map(r => ({
  'Reviewer Name': r.name,
  'Email': r.email,
  'Rating (out of 5)': r.rating,
  'Review Title': r.content.substring(0, 50).replace(/[\n\r]+/g, ' '),
  'Review Body': r.content.replace(/[\n\r]+/g, ' '),
  'Date': new Date(r.createdAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }),
  'Has Photo': r.imageUrl ? 'Yes' : 'No',
  'Photo URL': r.imageUrl ? r.imageUrl.split('?')[0] : ''
}));

const ws = XLSX.utils.json_to_sheet(rows);

// Auto-width columns
const colWidths = Object.keys(rows[0]).map(key => ({
  wch: Math.max(key.length, ...rows.map(r => String(r[key] || '').length > 60 ? 60 : String(r[key] || '').length)) + 2
}));
ws['!cols'] = colWidths;

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'Reviews');
const outPath = 'C:\\Users\\abhay\\OneDrive\\Desktop\\website\\LightInMotion_Customer_Reviews.xlsx';
XLSX.writeFile(wb, outPath);
console.log(`Excel file created at: ${outPath} with ${rows.length} reviews`);
