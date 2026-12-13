#!/usr/bin/env bash
set -euo pipefail

BASE="/Users/nurkamol/shifobook"
LOGS="$BASE/.preview-logs"
mkdir -p "$LOGS"

# ============================================================
# 1. Start apps/api (NestJS) on port 4000
# ============================================================
echo ">>> Starting apps/api (NestJS API) ..."
nohup pnpm dev > "$LOGS/api.log" 2>&1 &
API_PID=$!
echo "$API_PID" > "$LOGS/api.pid"
sleep 2

# ============================================================
# 2. Start apps/patient-web on port 3000
# ============================================================
echo ">>> Starting apps/patient-web (Next.js Patient App) ..."
nohup pnpm dev > "$LOGS/patient-web.log" 2>&1 &
PW_PID=$!
echo "$PW_PID" > "$LOGS/patient-web.pid"
sleep 2

# ============================================================
# 3. Start apps/clinic-portal on port 3001
# ============================================================
echo ">>> Starting apps/clinic-portal (Clinic Portal) ..."
nohup pnpm dev > "$LOGS/clinic-portal.log" 2>&1 &
CP_PID=$!
echo "$CP_PID" > "$LOGS/clinic-portal.pid"
sleep 2

# ============================================================
# 4. Start Cloudflare tunnel for public HTTPS access
# ============================================================
echo ">>> Starting Cloudflare tunnel for public HTTPS ..."
npx cloudflared tunnel --url http://localhost:3000 > "$LOGS/cloudflare.log" 2>&1 &
CF_PID=$!
echo "$CF_PID" > "$LOGS/cloudflare.pid"
sleep 3

# ============================================================
# 5. Verify all services are responding
# ============================================================
echo ""
echo "=== Verifying services are responding... ==="

API_OK=false
PW_OK=false
CP_OK=false
CF_URL=""

for i in {1..20}; do
    # Check API
    if curl -sf http://localhost:4000/health > /dev/null 2>&1; then
        API_OK=true
        echo "  ✅ API (port 4000) responding"
    fi

    # Check Patient Web
    if curl -sf http://localhost:3000/ > /dev/null 2>&1; then
        PW_OK=true
        echo "  ✅ Patient Web (port 3000) responding"
    fi

    # Check Clinic Portal
    if curl -sf http://localhost:3001/ > /dev/null 2>&1; then
        CP_OK=true
        echo "  ✅ Clinic Portal (port 3001) responding"
    fi

    # Check Cloudflare tunnel URL
    if [ -z "$CF_URL" ] && [ -f "$LOGS/cloudflare.log" ]; then
        CF_URL=$(grep -o 'https://[^ ]*' "$LOGS/cloudflare.log" | head -1)
    fi

    if [ "$API_OK" = true ] && [ "$PW_OK" = true ] && [ "$CP_OK" = true ] && [ -n "$CF_URL" ]; then
        break
    fi
    sleep 1
done

# ============================================================
# 6. Print results
# ============================================================
echo ""
echo "============================================================"
echo "SHIFOBOK PREVIEW ENVIRONMENT IS READY"
echo "============================================================"
echo ""

echo "--- Localhost URLs ---"
echo "API Server:        http://localhost:4000"
echo "API Docs:          http://localhost:4000/docs"
echo "Patient Web:       http://localhost:3000"
echo "Clinic Portal:     http://localhost:3001"
echo ""

echo "--- Public HTTPS (Cloudflare Tunnel) ---"
if [ -n "$CF_URL" ]; then
    echo "Patient App (phone): $CF_URL"
else
    echo "Cloudflare tunnel URL: see $LOGS/cloudflare.log"
fi

echo ""
echo "--- Process IDs ---"
echo "API Server:        $API_PID (log: $LOGS/api.log)"
echo "Patient Web:       $PW_PID (log: $LOGS/patient-web.log)"
echo "Clinic Portal:     $CP_PID (log: $LOGS/clinic-portal.log)"
echo "Cloudflare tunnel: $CF_PID (log: $LOGS/cloudflare.log)"
echo ""

echo "=== STOP COMMANDS ==="
echo "To kill everything later, run:"
echo "  kill \$(cat $LOGS/api.pid $LOGS/patient-web.pid $LOGS/clinic-portal.pid $LOGS/cloudflare.pid) 2>/dev/null"
echo "  pkill -f 'nohup pnpm dev' 2>/dev/null"
echo "  npx cloudflared tunnel --kill 2>/dev/null"
echo ""
echo "Logs directory: $LOGS"
echo "============================================================"
