@echo off
cd /d "%~dp0mobile"
echo Starting Hen Management Mobile App for Expo Go (with Tunnel & Clean Cache)...
npx expo start --go -c --tunnel
pause
