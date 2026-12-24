// The cast, and the scenes that don't belong to one job.
const CAST = {
  crumb: { name: 'Professor Crumb', role: 'Headmistress. Safes, manners.' },
  stitch: { name: 'Stitch', role: 'Computers, disguises, snacks.' },
  barnaby: { name: 'Barnaby', role: 'Getaway tandem.' },
  pinch: { name: 'Mr Pinch', role: 'Manager' },
  dot: { name: 'Dot', role: 'Teller' },
  dennis: { name: 'Dennis', role: 'Bank IT' },
  ohara: { name: 'Mrs O\'Hara', role: 'Customer' },
  wendell: { name: 'Wendell', role: 'Baker' },
  ines: { name: 'Ines', role: 'Sailor' },
  tarquin: { name: 'Tarquin', role: 'Nephew' },
  duchess: { name: 'The Duchess', role: 'Private client' },
  magpie: { name: 'Magpie', role: 'Nightjar' },
  jackdaw: { name: 'Jackdaw', role: 'Nightjar' },
  shrike: { name: 'Shrike', role: 'Nightjar' },
};
const TERMS = ['Getting in', 'Being someone else', 'Reading what isn\'t yours', 'Making others do it'];

const ENDING = [
  ['crumb', 'The true deed to 9 Baths Lane. My grandmother\'s signature, and a ring from her teacup.'],
  ['barnaby', 'So that\'s it? We robbed a bank, twelve times, and now we just... hand in the evidence?'],
  ['pinch', 'Stop right there! Thieves! I\'ll have the lot of you locked up. I have your fingerprints on EVERYTHING!'],
  ['crumb', 'I should hope so. Would you open the envelope, Stitch? The one I have been carrying since the first lesson.'],
  ['stitch', 'It\'s a letter. "I hereby give Heist School permission to test every lock at Pelican Mutual and Pelican Private." Signed and dated. The week before we started.'],
  ['pinch', 'Signed by whom? I run this bank!'],
  ['ohara', 'You run it, dear. I own it. My grandfather was the one with the herring.'],
  ['ohara', 'Six years I couldn\'t sign in to my own bank. I thought, if nobody will tell me what\'s wrong with it, I shall hire someone who will.'],
  ['crumb', 'Now, class. We did exactly what the Nightjars do. What made ours a lesson and theirs a crime is one sheet of paper, signed in advance. Never pick a lock without it.'],
  ['barnaby', 'I\'d have worn a tie if I\'d known it was legal.'],
];

const TOOLS = {
  page: { name: 'Page', about: 'What the bank sent your browser. Press Edit to change your own copy.' },
  requests: { name: 'Requests', about: 'Every question your browser asked, and the answer it got.' },
  cookies: { name: 'Cookies', about: 'Notes the bank left in your browser. It reads them back on every visit.' },
  console: { name: 'Console', about: 'Runs JavaScript as part of the page on the left.' },
  drop: { name: 'Drop box', about: 'Everything that arrives at crew.example.' },
  mypage: { name: 'Your page', about: 'Your own website. Anyone who opens the link gets this.' },
};
