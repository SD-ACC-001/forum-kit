/* FORUM KIT — settings. Fill these in after deploying the Google back end. */
window.FK_CONFIG = {
  // Apps Script web app URL (ends in /exec). Leave blank to run the built-in demo.
  API_URL: "https://script.google.com/macros/s/AKfycbyOwQ2HYQIyWL0nzHDGUbG7aUQtXX3swkLKrcQFb6I6GgNQeitJfwUKIwo1Ox4oNYQs/exec",
  // OAuth web client ID for "Sign in with Google" (….apps.googleusercontent.com)
  CLIENT_ID: "941945769235-qe85nhru6ku5n0k3ratfldsfa5prf0j8.apps.googleusercontent.com",
  // Only Google accounts on this domain can make changes
  DOMAIN: "nktheatrearts.org.uk",
  // Public address of this app; QR tags point here. Blank = wherever the app is running.
  SITE_URL: "https://sd-acc-001.github.io/forum-kit/",
  // Link to the Google Sheet database (shown to signed-in crew)
  SHEET_URL: "https://docs.google.com/spreadsheets/d/1AXyKD8TgPOWQPFeo7u7tWYe_xK5qzhbPJEpys4Qe77k/edit",
  VENUE: "The Forum Theatre",
  // TEMPORARY location list. Each gets its own scannable tag. Codes: capitals, numbers and hyphens only.
  // Change names freely; keep a code once its tag is printed and stuck up.
  LOCATIONS: [
    {code:"STAGE",   name:"Stage"},
    {code:"FOH-BAR", name:"Rig · FOH bar"},
    {code:"LX1",     name:"Rig · LX1"},
    {code:"LX2",     name:"Rig · LX2"},
    {code:"LX3",     name:"Rig · LX3"},
    {code:"CTRL",    name:"Control room"},
    {code:"RF",      name:"RF rack"},
    {code:"LX-ST",   name:"LX store"},
    {code:"SND-ST",  name:"Sound store"},
    {code:"RIG-ST",  name:"Rigging store"},
    {code:"REH",     name:"Rehearsal room"}
  ]
};
