import api from '../config/axios'

function SignIn() {
  const handleSignIn = () => {
    window.location.assign(
      new URL('/auth/linkedin', api.defaults.baseURL).toString(),
    )
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f5f5f5', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ width: '100%', maxWidth: 360, padding: '0 24px' }}>
        <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: 6, padding: '32px 28px' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: '#1a1a1a', margin: 0 }}>PostScheduler</h1>
          <p style={{ fontSize: 14, color: '#666', margin: '8px 0 24px', lineHeight: 1.5 }}>
            Sign in to manage your scheduled posts.
          </p>

          <button
            onClick={handleSignIn}
            style={{
              width: '100%',
              padding: '10px 16px',
              background: '#0A66C2',
              color: '#fff',
              border: '1px solid #0A66C2',
              borderRadius: 4,
              fontSize: 14,
              fontWeight: 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
            onMouseOver={(e) => (e.currentTarget.style.background = '#084d92')}
            onMouseOut={(e) => (e.currentTarget.style.background = '#0A66C2')}
          >
            Continue with LinkedIn
          </button>

          <p style={{ fontSize: 12, color: '#888', margin: '20px 0 0', lineHeight: 1.5 }}>
            You will be redirected to LinkedIn to authorize access.
          </p>
        </div>

       
      </div>
    </div>
  )
}

export default SignIn