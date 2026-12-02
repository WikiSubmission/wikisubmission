#!/bin/sh
# Run inside the image build. Fails early with the variable names when either is missing, and
# because the check lives in a file, the build log never echoes the values.
missing=""
[ -n "$NEXT_PUBLIC_SUPABASE_URL" ] || missing="$missing NEXT_PUBLIC_SUPABASE_URL"
[ -n "$NEXT_PUBLIC_SUPABASE_ANON_KEY" ] || missing="$missing NEXT_PUBLIC_SUPABASE_ANON_KEY"
if [ -n "$missing" ]; then
  echo "Set these as variables on the web service before building:$missing"
  exit 1
fi
echo "build variables present"
