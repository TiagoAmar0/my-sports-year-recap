import { redirect } from 'next/navigation'

// Landing page arrives with Strava login (step 6).
export default function Home() {
  redirect('/demo')
}
