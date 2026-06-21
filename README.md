# Flycon AI — Summer Internship Application Form

Glassmorphism internship application form with a protected admin dashboard.
Data is stored in `data/submissions.json` and mirrored automatically into
`data/submissions.xlsx` (Excel) every time someone applies.

---

## ⚠️ Zaroori baat (IMPORTANT — Live Server ke baare mein)

Ye project sirf static HTML/CSS/JS nahi hai — is mein ek **Node.js backend** bhi hai
(form data Excel file mein save karne, file upload handle karne, aur admin
login/password protect karne ke liye). **VS Code ka "Live Server" extension sirf
static files serve karta hai — ye backend code run nahi kar sakta.**

Is liye form ko chalane ke liye **VS Code ka built-in terminal** use karein,
"Live Server" ki bajaye neeche diye steps follow karein. Browser mein dekhne ka
tareeqa bilkul same rahega (`http://localhost:3000`), bas server Live Server ke
bajaye Node se chalega.

---

## Setup (sirf ek dafa)

1. [Node.js](https://nodejs.org) install karein (agar pehle se nahi hai) — LTS version le lein.
2. Project folder VS Code mein open karein.
3. VS Code terminal kholein (`Ctrl + ~`) aur ye command chalayein:

   ```bash
   npm install
   ```

   Ye sab required packages (express, multer, xlsx, express-session) install kar dega.

## Run karna (har dafa)

```bash
npm start
```

Terminal mein ye dikhega:

```
Flycon AI Internship Form is running!
➜  Form:        http://localhost:3000
➜  Admin Login: http://localhost:3000/admin
```

Browser mein `http://localhost:3000` open karein — form wahan dikhega.
Server band karne ke liye terminal mein `Ctrl + C` dabayein.

---

## Admin Dashboard

URL: `http://localhost:3000/admin`

- **Username:** `Nomi`
- **Password:** `nomi123`

(Ye dono `server.js` file ke shuru mein `ADMIN_USERNAME` aur `ADMIN_PASSWORD`
variables mein hain — wahan se change kar sakte hain.)

Admin dashboard se aap:
- Sab applications table form mein dekh sakte hain (search + domain filter ke saath)
- Har applicant ka resume download kar sakte hain
- Ek click mein poori Excel file download kar sakte hain (`Download Excel` button)
- Koi entry delete bhi kar sakte hain

Normal users ko admin panel ka URL pata bhi ho, tab bhi unhe login ke baghair
kuch nahi dikhega — sirf login form dikhega.

---

## Form fields

- First name, Last name *(required)*
- Email *(required)*
- Phone number
- University / Institution
- LinkedIn profile
- Portfolio / GitHub link
- Domain selection — UI/UX Designing, Frontend Development, Backend Development,
  Artificial Intelligence, Machine Learning *(required, ek choose karna hai)*
- Short message (why join Flycon AI)
- Resume upload — PDF / DOC / DOCX, max 5MB *(required)*

Submit hone ke baad success screen aata hai jisme **"Submit another response"**
button hota hai — usse form dobara khaali ho jata hai naye applicant ke liye.

---

## Project structure

```
flycon-internship/
├── server.js              # backend (Express)
├── package.json
├── data/
│   ├── submissions.json   # all responses (source of truth)
│   └── submissions.xlsx   # auto-generated Excel export (admin only)
├── uploads/                # uploaded resumes
└── public/
    ├── index.html          # the application form
    ├── css/style.css
    ├── js/script.js
    └── admin/
        ├── login.html
        ├── dashboard.html
        ├── admin.css
        ├── admin-login.js
        └── admin-dashboard.js
```

## Domains aur fields change karna ho to

- Domains ki list `public/index.html` mein `#domainChips` ke andar aur
  `server.js` mein `VALID_DOMAINS` array dono jagah update karein (match hona zaroori hai).
- Naye form fields add karne hain to `public/index.html` mein `<div class="field">`
  copy karke naya field add karein, aur `server.js` ke `/api/submit` route mein
  us field ko `req.body` se read karke `newEntry` object mein add karein.
