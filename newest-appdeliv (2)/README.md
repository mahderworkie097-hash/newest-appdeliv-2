# KING MASS Delivery (ኪንግ ማስ) - VS Code & PostgreSQL Run Guide

ይህ መመሪያ ፕሮጀክቱን በ **VS Code** ውስጥ ከእርስዎ **PostgreSQL** ዳታቤዝ ጋር በቀላሉ ለማስኬድ (Run ለማድረግ) ደረጃ በደረጃ ያብራራል።

---

## 🚀 በ VS Code ውስጥ ከ PostgreSQL ጋር ማስኬድ (Step-by-Step)

### ደረጃ 1: ኮዱን በ VS Code መክፈት
1. የፕሮጀክቱን ፎልደር በ **VS Code** ይክፈቱ (`File` -> `Open Folder...`)።
2. የ VS Code ተርሚናል ይክፈቱ (`Ctrl + \`` ወይም `Terminal -> New Terminal`)።

### ደረጃ 2: ዲፔንደንሲዎችን መጫን
```bash
npm install
```

### ደረጃ 3: የ `.env` ፋይል ማዘጋጀት
በፕሮጀክቱ ዋና ፎልደር ውስጥ `.env` የሚል ፋይል ይፍጠሩ (ወይም ከ `.env.example` ኮፒ ያድርጉ)፦

```env
# አማራጭ 1: በቀጥታ በ DATABASE_URL (በጣም ፈጣንና ቀላል)
DATABASE_URL="postgresql://postgres:የእርስዎ_የይለፍ_ቃል@localhost:5432/king_mass_db"

# አማራጭ 2: በተናጠል
PGHOST="localhost"
PGPORT="5432"
PGUSER="postgres"
PGPASSWORD="የእርስዎ_የይለፍ_ቃል"
PGDATABASE="king_mass_db"
```

### ደረጃ 4: የ PostgreSQL ዳታቤዝ እና ቴብሎችን (Tables) በ1 ትዕዛዝ ማዘጋጀት
በ VS Code ተርሚናል ውስጥ የሚከተለውን አንድ ትዕዛዝ ብቻ ያስገቡ፦
```bash
npm run db:init
```
*ይህ ትዕዛዝ `king_mass_db` የተባለውን ዳታቤዝ በራስ-ሰር ይፈጥራል፣ `schema.sql` ውስጥ ያሉትን ቴብሎች (`users`, `orders`, `payment_methods`, `chat_messages`) ያዘጋጃል እንዲሁም የሙከራ ተጠቃሚዎችን እና የዳሸን/ሲቢኢ ክፍያ አካውንቶችን ይዘረዝራል!*

ወይም በ `psql` መጠቀም ከፈለጉ፦
```bash
psql -U postgres -f schema.sql
```

### ደረጃ 5: ፕሮጀክቱን ማስኬድ
```bash
npm run dev
```

አሁን ብራውዘርዎ ላይ **`http://localhost:3000`** ከፍተው ሙሉውን ሲስተም በ PostgreSQL ዳታቤዝ መጠቀም ይችላሉ! 🎉

---

## 📋 የዳታቤዝ አወቃቀር (Database Tables in `schema.sql`)
1. **`users`**: የተጠቃሚዎች መለያ፣ ኢሜይል፣ ስም፣ የተቀመጠ የይለፍ ቃል፣ አድራሻ፣ ስልክ ቁጥር እና የኪስ ቀሪ ሂሳብ።
2. **`orders`**: የደንበኞች ትዕዛዝ ታሪክ፣ የታዘዙ ምግቦች ዝርዝር (በ JSONB)፣ የኢትዮጵያ ብር እና ዶላር ጠቅላላ ሂሳብ፣ የክፍያ መንገድ እና የአሽከርካሪ ስም።
3. **`payment_methods`**: የተጠቃሚዎች የዳሸን ባንክ (Dashen Bank)፣ ሲቢኢ (CBE) እና ቪዛ/ማስተርካርድ ዝርዝሮች።
4. **`chat_messages`**: በትዕዛዝ ወቅት በተጠቃሚው እና በሞተር አሽከርካሪው (አበበ በቀለ) መካከል የሚደረግ የቀጥታ ውይይት።

---

## 🛡️ የተለዋዋጭ አሰራር (Dual Storage Architecture)
- ኮምፒውተርዎ ላይ PostgreSQL እየሰራ ከሆነ ሲስተሙ በቀጥታ በ **PostgreSQL (Drizzle ORM)** ይሰራል!
- PostgreSQL ባልተከፈተበት ወይም በክላውድ ፕሪቪው ወቅት ሲስተሙ ሳይቋረጥ በ `db.json` ማከማቻ ያለምንም ችግር መስራቱን ይቀጥላል።
