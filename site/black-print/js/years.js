// Puts "now" on the ruler of the years, and lets what goes on today run up to it (css/years.css).
const FIRST_YEAR = 2017;
const ALL_MONTHS = 132;

const today = new Date();
const months = (today.getFullYear() - FIRST_YEAR) * 12 + today.getMonth() + today.getDate() / 31;
document.querySelector('.way').style.setProperty('--now', Math.min(months, ALL_MONTHS));
