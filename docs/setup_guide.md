# QoroLabs HRMS — Complete Setup Guide

## 1. System Requirements
- **Python**: 3.11+ (tested on Python 3.14.0)
- **Node.js & npm**: Node 18+ / npm 9+ (tested on Node v22.17.1, npm 11.17.0)
- **MySQL Server**: 8.x (tested on MySQL 8.0.44, Windows service `MySQL80`)
- **MySQL Workbench**: 8.0 (optional GUI)
- **Expo Go** (optional, for testing the Employee Mobile App on Android/iOS devices)

## 2. Backend & MySQL Setup
1. Open `backend/.env` (or copy `backend/.env.example` to `backend/.env`):
   ```ini
   SECRET_KEY=change_this_to_a_long_random_secret
   JWT_SECRET_KEY=change_this_to_another_long_random_secret
   DB_HOST=localhost
   DB_PORT=3306
   DB_NAME=qorolabs_hrms
   DB_USER=root
   DB_PASSWORD=anand
   DB_CHARSET=utf8mb4
   FLASK_ENV=development
   DEBUG=True
   FRONTEND_URL=http://localhost:5173
   ```
2. Install Python packages & initialize database:
   ```powershell
   cd d:\HRMS\backend
   pip install -r requirements.txt
   python -m flask --app run db upgrade
   python -m flask --app run seed
   ```
3. Start the Flask API server:
   ```powershell
   python run.py
   ```
   Verify health at `http://localhost:5000/api/health`.

## 3. Admin Web Dashboard Setup
```powershell
cd d:\HRMS\admin-frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

## 4. Employee Mobile Application Setup
```powershell
cd d:\HRMS\employee-mobile
npm install --legacy-peer-deps
npx expo start
```
- Press `a` for Android emulator (`http://10.0.2.2:5000/api` is configured automatically for Android) or `w` for Expo Web (`http://localhost:5000/api`).
- For physical devices on your LAN, set `EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:5000/api`.
