import { redirect } from "next/navigation"

// Email/password sign-up (and its OTP verification step) was retired — MyScope
// is Google-only. This redirect keeps any old verification links/bookmarks
// working by sending them to the Google sign-in page.
export default function VerifyEmailRedirectPage() {
  redirect("/auth/login")
}
