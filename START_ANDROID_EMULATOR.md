# START ANDROID EMULATOR - STEP BY STEP GUIDE

**Status:** ✅ Android Studio is installed and starting...

**Issue:** No Android Virtual Devices (AVDs) created yet. We need to create one first.

---

## 🚀 QUICK METHOD - CREATE & START EMULATOR

### Step 1: Wait for Android Studio to Open

✅ **Android Studio is launching now...** (wait 10-20 seconds)

### Step 2: Create Virtual Device (First Time Only)

Once Android Studio opens:

1. **If you see a project:**
   - Click **Tools** → **Device Manager**

2. **If you see welcome screen:**
   - Click **More Actions** (three dots) → **Virtual Device Manager**
   - OR click **Customize** → **Device Manager**

3. **In Device Manager window:**
   - Click **Create Device** (or **+** button)

### Step 3: Choose Device Type

1. **Category:** Phone
2. **Device:** Select **Pixel 5** (recommended)
   - Or any device with **Play Store** icon ✅
3. Click **Next**

### Step 4: Select System Image

1. **Release Name:** Choose **Tiramisu** (Android 13) or **UpsideDownCake** (Android 14)
2. **ABI:** x86_64 (fastest on Windows)
3. **Target:** Choose one with **Google Play** icon ✅
4. Click **Download** (if not downloaded yet)
   - Wait 5-10 minutes for download
5. Click **Next**

### Step 5: Configure AVD

1. **AVD Name:** Keep default or name it "Pixel_5_API_33"
2. **Startup orientation:** Portrait
3. **Graphics:** Automatic (or Hardware if fast PC)
4. Click **Show Advanced Settings** (optional):
   - **RAM:** 2048 MB (or more if you have RAM)
   - **Internal Storage:** 2048 MB
5. Click **Finish**

### Step 6: Start Emulator

1. In Device Manager, find your new device
2. Click the **▶️ Play** button
3. Wait 1-2 minutes for emulator to boot
4. ✅ **Android home screen appears!**

---

## ⚡ ALTERNATIVE - USE EXPO'S AUTO-START

**If creating emulator is too complex, let Expo do it:**

```powershell
# Open PowerShell
cd "d:\Managment\HEN PROJECT\mobile"
npx expo start

# Press 'a' key
# Expo will try to find/start an emulator automatically
```

---

## 🎯 AFTER EMULATOR STARTS

### Method 1: Use Expo CLI (Recommended)

```powershell
# In PowerShell
cd "d:\Managment\HEN PROJECT\mobile"
npx expo start

# Wait for Metro bundler to load
# Press 'a' key
# App installs automatically on emulator ✅
```

### Method 2: Manual APK Install

```powershell
# Find your APK
cd "d:\Managment\HEN PROJECT"

# Check if ADB is in PATH
adb devices

# If emulator is running, you'll see:
# List of devices attached
# emulator-5554   device

# Install APK
adb install HenManagement-eas.apk
```

---

## 🔧 TROUBLESHOOTING

### Problem: "Android Studio won't open"

**Solution 1 - Check if running:**
```powershell
Get-Process -Name "studio64" -ErrorAction SilentlyContinue
```

**Solution 2 - Restart:**
```powershell
Stop-Process -Name "studio64" -Force -ErrorAction SilentlyContinue
Start-Process "C:\Program Files\Android\Android Studio\bin\studio64.exe"
```

### Problem: "No Create Device button visible"

**Solution:**
```
1. Close Android Studio
2. Reopen it
3. Click "More Actions" → "Virtual Device Manager"
4. Look for "Create Device" or "+" button at top
```

### Problem: "Emulator is too slow"

**Solution 1 - Enable Hardware Acceleration:**
```
1. In Device Manager, click Edit (pencil icon) on your AVD
2. Show Advanced Settings
3. Emulated Performance → Graphics → Change to "Hardware"
4. Click Finish
```

**Solution 2 - Use lighter system image:**
- Choose Android 11 (API 30) instead of 13/14
- Use x86_64 architecture
- Reduce RAM to 1024 MB if PC is slow

### Problem: "Download is stuck"

**Solution:**
```
1. Cancel download
2. Close Device Manager
3. Reopen and try again
4. Or choose a different system image
```

### Problem: "Emulator won't start"

**Solution - Check BIOS virtualization:**
```
1. Restart PC
2. Enter BIOS (press F2/F10/Del during boot)
3. Enable Intel VT-x or AMD-V
4. Save and restart
```

**Solution - Use ARM image:**
```
1. In system image selection, choose ARM64 instead of x86_64
2. It's slower but works without virtualization
```

---

## 📋 CHECKLIST - CREATE EMULATOR

Follow this checklist:

- [ ] Android Studio opened
- [ ] Device Manager accessed
- [ ] "Create Device" clicked
- [ ] Pixel 5 selected
- [ ] Android 13 (Tiramisu) system image downloaded
- [ ] AVD configuration completed
- [ ] Emulator started (▶️ Play button clicked)
- [ ] Android home screen visible
- [ ] Expo app installed/launched

---

## 🎮 EMULATOR CONTROLS

Once emulator is running:

| Button | Function |
|--------|----------|
| **Power** | Turn screen on/off |
| **Volume +/-** | Adjust volume |
| **Back** | Android back button |
| **Home** | Go to home screen |
| **Overview** | Recent apps |
| **Rotate** | Rotate screen |
| **...** (More) | Camera, location, cellular, etc. |

**Keyboard shortcuts:**
- `Ctrl + M` - Menu
- `Ctrl + H` - Home
- `Ctrl + B` - Back
- `Ctrl + Left/Right` - Rotate

---

## 🚀 QUICK START YOUR APP ON EMULATOR

**Once emulator is running:**

### Option 1: Via Expo (Easiest)

```powershell
# PowerShell
cd "d:\Managment\HEN PROJECT\mobile"
npx expo start

# Wait for QR code to appear
# Press 'a' key
# App installs and opens automatically ✅
```

### Option 2: Via APK Install

```powershell
# Check emulator is detected
adb devices

# Install APK
adb install "d:\Managment\HEN PROJECT\HenManagement-eas.apk"

# Open app drawer and launch "Hen Management"
```

---

## 📱 WHAT YOU'LL SEE

After app launches on emulator:

1. **Splash Screen** (if configured)
2. **Login Screen**
   - Email/Phone input
   - Password input
   - Login button

3. **After Login - Dashboard:**
   - Summary cards (Customers, Hens, Payments)
   - Navigation tabs at bottom

4. **Test the Fixed Screens:**
   - **Add Customer:** No address/photo fields ✅
   - **Add Hen:** Camera-only button ✅

---

## ⚡ FASTEST METHOD (If Setup is Taking Too Long)

**Use your physical Android phone instead:**

1. **Install Expo Go** from Play Store
2. **Run command:**
   ```powershell
   cd "d:\Managment\HEN PROJECT\mobile"
   npx expo start --tunnel
   ```
3. **Scan QR code** with Expo Go app
4. **App opens in 30 seconds!** 🎉

**Benefits:**
- ✅ No emulator setup needed
- ✅ Real device performance
- ✅ Camera actually works
- ✅ Faster and easier

---

## 📊 SYSTEM REQUIREMENTS FOR EMULATOR

**Minimum:**
- CPU: Intel/AMD with virtualization (VT-x/AMD-V)
- RAM: 8 GB (4 GB system + 4 GB Android)
- Disk: 10 GB free space
- Graphics: OpenGL 2.0+

**Recommended:**
- CPU: Intel i5/i7 or AMD Ryzen 5/7
- RAM: 16 GB (8 GB system + 8 GB Android)
- Disk: 20 GB free SSD space
- Graphics: Dedicated GPU

**If your PC doesn't meet requirements:**
→ Use physical Android phone with Expo Go instead ⭐

---

## 🎯 CURRENT STATUS

✅ **Android Studio:** Installed and started
✅ **Android SDK:** Found at C:\Android\Sdk
✅ **Emulator binary:** Found
❌ **Virtual Device:** Not created yet (need to create)

**Next Step:** Follow Step 2-6 above to create your first AVD

---

## 💡 TIPS

- **First boot takes 2-3 minutes** - be patient
- **Keep emulator running** - restarting is slow
- **Use snapshot** - enable quick boot in AVD settings
- **Close other apps** - emulator uses lots of RAM
- **Use SSD** - much faster than HDD

---

## 🆘 STILL HAVING TROUBLE?

**Use Physical Phone Method:**

It's honestly **faster and easier**:

1. Install Expo Go on your phone (2 minutes)
2. Run `npx expo start --tunnel` (30 seconds)
3. Scan QR code (10 seconds)
4. **Done!** App running on real device ✅

**vs Emulator:**
1. Create AVD (10 minutes)
2. Download system image (5-10 minutes)
3. Wait for emulator to boot (2-3 minutes)
4. Install app (1 minute)
5. **Done!** (20-25 minutes total)

**Recommendation:** Use phone for now, set up emulator later when you have time.

---

## 📞 WHAT TO DO RIGHT NOW

**EASIEST PATH:**

1. **Keep Android Studio window open** (it's starting)
2. **Meanwhile, use your phone:**
   ```powershell
   cd "d:\Managment\HEN PROJECT\mobile"
   npx expo start --tunnel
   ```
3. **Install Expo Go** on phone
4. **Scan QR code**
5. **See your app in 1 minute!** ✅

**Later, when you have time:**
- Follow emulator setup steps above
- Create AVD for future testing

---

**🎉 Android Studio is launching. Wait for it to fully open, then follow Step 2 above to create your virtual device!**

**OR use your phone right now for instant results! 📱**
