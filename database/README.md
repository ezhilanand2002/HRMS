# MySQL Database Setup, Schema, Backup & Restore Guide

## 1. Prerequisites
- MySQL Server 8.x running (`MySQL80` service on Windows)
- MySQL Workbench 8.0 (optional GUI)
- Python 3.11+ with dependencies from `backend/requirements.txt`

## 2. Schema Creation & Migrations
1. Configure `backend/.env` (copy from `backend/.env.example`) with your MySQL credentials.
2. Create the database & run Alembic migrations:
   ```powershell
   cd backend
   python -m flask --app run db upgrade
   python -m flask --app run seed
   ```
   Or import the standalone SQL files in this folder using MySQL Workbench or `mysql.exe`:
   ```powershell
   & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p -e "CREATE DATABASE IF NOT EXISTS qorolabs_hrms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p qorolabs_hrms < database/schema.sql
   & "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p qorolabs_hrms < database/seed.sql
   ```

## 3. Admin Account Creation
Running `python -m flask --app run seed` creates the default Company Admin and role accounts:
- **Company Admin**: `admin@qorolabs.com` / `Admin@123`
- **HR Manager**: `hr@qorolabs.com` / `HrManager@123`
- **Manager**: `manager@qorolabs.com` / `Manager@123`
- **Payroll / Finance**: `payroll@qorolabs.com` / `Payroll@123`
- **Employee**: `employee@qorolabs.com` / `Employee@123`

## 4. Backup & Restore Instructions
### Backup (Windows PowerShell)
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" -u root -p --single-transaction --routines --triggers qorolabs_hrms > backup_qorolabs_hrms.sql
```
### Restore
```powershell
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p qorolabs_hrms < backup_qorolabs_hrms.sql
```
