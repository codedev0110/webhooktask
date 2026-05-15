# Outlook Email Management — Quraşdırma Təlimatı

## Nədir?
Müxtəlif Outlook hesablarını bir panel üzərindən idarə etməyə imkan verən veb tətbiq. Email oxuma, göndərmə, cavablama və real-time bildirişlər dəstəklənir.

## Tələblər
- Node.js (v18+)
- ngrok hesabı (pulsuz)
- Microsoft Azure App Registration

## Quraşdırma

**1. Repo-nu clone edin:**
```bash
git clone <repo-url>
cd <repo-qovluğu>
```

**2. Backend:**
```bash
cd backend
npm install
cp .env.example .env
# .env faylını öz dəyərlərinizlə doldurun
npx prisma generate
npx prisma db push
npm run dev
```

**3. Frontend (yeni terminal):**
```bash
cd frontend
npm install
npm run dev
```

**4. ngrok (yeni terminal):**
```bash
ngrok http 3000
```
Çıxan URL-i `.env`-ə əlavə edin:
```env
PUBLIC_WEBHOOK_BASE_URL=https://xxxx.ngrok-free.app
```
Sonra backend-i yenidən başladın.

## .env Dəyişənləri
```env
DATABASE_URL=
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT=
MICROSOFT_REDIRECT_URI=
JWT_SECRET=
TOKEN_ENCRYPTION_KEY=
FRONTEND_URL=
PUBLIC_WEBHOOK_BASE_URL=
POLL_INTERVAL_MINUTES=
```

## İstifadə
1. `http://localhost:5173` ünvanını açın
2. **Connect Outlook** düyməsinə basın
3. Microsoft hesabınızla daxil olun
4. Email-ləriniz avtomatik yüklənəcək