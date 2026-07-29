# P2P Payment Engine & Passbook Frontend
A high-performance peer-to-peer (P2P) payment processing engine featuring an event-driven architecture built with **Node.js, Express, MongoDB, and Apache Kafka**, paired with a custom vanilla HTML/CSS/JS passbook-aesthetic single-page interface (`index.html`, `app.js`, and `style.css`).
---
## 🚀 Features

* **Event-Driven Architecture**: Uses Apache Kafka to decouple payment request ingestion from background ledger settlement.
* **Passbook Interface**: Single-page vanilla HTML/CSS layout styled with IBM Plex Mono typography and traditional accounting color conventions.
* **Idempotency Support**: Generates unique client-side transaction keys via `crypto.randomUUID()` to prevent duplicate payments.
* **Dynamic User Switcher**: Built-in header account picker that queries backend user states instantly using `localStorage` persistence.

---

## 🛠️ Technology Stack

* **Backend**: Node.js, Express.js, Mongoose (MongoDB Atlas), KafkaJS (Apache Kafka)
* **Frontend**: Vanilla HTML5, CSS (`style.css`), Plain JavaScript (`app.js`)
* **Development Utilities**: `npx serve` for secure local context hosting

---

## 📂 Project Structure

```text
p2p-payment-engine/
├── src/
│   ├── controllers/       # Route controllers (Users, Transactions)
│   ├── models/            # Mongoose schemas (User, Transaction)
│   ├── routes/            # Express route mappings
│   └── services/          # Kafka broker and business logic
├── frontend/              # Passbook UI
│   ├── index.html         # Wallet Dashboard & Account Passbook
│   ├── style.css          # Custom accounting-themed styles
│   └── js/
│       └── app.js         # Shared API utilities and header account switcher
├── .env.example           # Environment configuration template
├── package.json           # Backend dependencies and scripts
└── server.js              # Application entry point
```
⚙️ Getting Started & Local Installation
1. Clone the Repository
Bash
git clone [https://github.com/Ronakrathore111/P2PLedger.git](https://github.com/Ronakrathore111/P2PLedger.git)
cd p2p-payment-engine
2. Install Dependencies
Bash
npm install
3. Configure Environment Variables
Create a .env file in your root directory based on your connection settings:

Code snippet
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
KAFKA_BROKER=localhost:9092
4. Run the Backend Server
Bash
npm run dev
5. Serve the Frontend
Open a separate terminal window and run a static server in your frontend directory to ensure a secure cryptographic context:

Bash
npx serve frontend
Open the provided local link (e.g., http://localhost:3000) in your brows
