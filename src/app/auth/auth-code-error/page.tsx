import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'

export default function AuthCodeErrorPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-10">
      <div className="wn-card w-full max-w-md">
        <div className="flex items-center justify-center mb-4">
          <AlertTriangle className="h-12 w-12 text-danger" />
        </div>
        <h1 className="wn-h2 text-center">Authentication Error</h1>
        <p className="mt-2 text-center text-sm text-muted">
          There was an issue with the authentication process. Please try again.
        </p>
        <div className="mt-4 text-center text-sm text-body">
          <p>This could be due to:</p>
          <ul className="mt-2 space-y-1 text-left">
            <li>• Expired authentication link</li>
            <li>• Invalid or missing authentication code</li>
            <li>• Network connectivity issues</li>
            <li>• Temporary service disruption</li>
          </ul>
        </div>
        <div className="mt-6 flex flex-col gap-3">
          <Link href="/auth/login" className="wn-btn w-full">
            Try Signing In Again
          </Link>
          <Link href="/" className="wn-btn-outline w-full">
            Return to Home
          </Link>
        </div>
      </div>
    </div>
  )
}
