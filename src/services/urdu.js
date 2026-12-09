const transliteration = {
  'ا':'a','آ':'aa','ب':'b','پ':'p','ت':'t','ٹ':'t','ث':'s','ج':'j','چ':'ch','ح':'h','خ':'kh',
  'د':'d','ڈ':'d','ذ':'z','ر':'r','ڑ':'r','ز':'z','ژ':'zh','س':'s','ش':'sh','ص':'s','ض':'z',
  'ط':'t','ظ':'z','ع':'','غ':'gh','ف':'f','ق':'q','ک':'k','گ':'g','ل':'l','م':'m','ن':'n','ں':'n',
  'و':'o','ہ':'h','ھ':'h','ء':"'",'ئ':'i','ی':'i','ے':'e','ؤ':'o','ۃ':'h','ۓ':'e',
  'َ':'a','ِ':'i','ُ':'u','ٰ':'a','ّ':'','ْ':'','ً':'an','ٍ':'in','ٌ':'un'
};
export function toRomanUrdu(value) {
  return Array.from(String(value || '')).map(character => transliteration[character] ?? character).join('')
    .replace(/\s+/g, ' ').replace(/\s+([,.;!?])/g, '$1');
}
