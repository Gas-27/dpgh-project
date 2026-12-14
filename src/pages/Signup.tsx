import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Zap, Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { EmailProblemNotice } from "@/components/EmailProblemNotice";
import {
  applySuggestedDomain,
  getEmailProblem,
  INVALID_EMAIL_SIGNUP_MESSAGE,
  isInvalidEmailSignupError,
  normalizeEmail,
} from "@/lib/emailCheck";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
);

const Signup = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleResendVerification = async () => {
    if (!pendingVerificationEmail) return;
    setResending(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: pendingVerificationEmail,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setResending(false);
    toast(
      error
        ? { title: "Could not resend email", description: error.message, variant: "destructive" }
        : { title: "Verification email sent", description: "Check your inbox and spam folder." },
    );
  };

  const handleGoogleSignup = async () => {
    setGoogleLoading(true);
    // Keep OAuth on the host where signup started.
    const appUrl = window.location.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${appUrl}/auth/callback`,
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });
    if (error) {
      toast({ title: "Google sign-up failed", description: error.message, variant: "destructive" });
      setGoogleLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate passwords match
    if (password !== confirmPassword) {
      toast({ title: "Passwords don't match", description: "Please enter matching passwords", variant: "destructive" });
      return;
    }
    
    const cleanEmail = normalizeEmail(email);
    setLoading(true);
    const problem = await getEmailProblem(cleanEmail);
    if (problem) {
      setEmailProblem(problem);
      setLoading(false);
      return;
    }
    setEmailProblem(null);

    // All new signups are created as "customer" (user) by default
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: { full_name: fullName, role: "customer" },
      },
    });
    setLoading(false);
    if (error) {
      if (isInvalidEmailSignupError(error.message)) {
        setEmailProblem(INVALID_EMAIL_SIGNUP_MESSAGE);
        toast({ title: "Signup failed", description: INVALID_EMAIL_SIGNUP_MESSAGE, variant: "destructive" });
      } else {
        toast({ title: "Signup failed", description: error.message, variant: "destructive" });
      }
    } else if (!data.session || !data.user?.email_confirmed_at) {
      // The account cannot be used until the email link is opened.
      if (data.session) await supabase.auth.signOut();
      setPendingVerificationEmail(cleanEmail);
    } else {
      // Safety check: verify new user is not an admin
      if (data.user?.id) {
        const { data: rolesData } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id);
        
        if (rolesData?.some(r => r.role === "admin")) {
          await supabase.auth.signOut();
          toast({ 
            title: "Access Denied", 
            description: "Admin accounts cannot be created through signup", 
            variant: "destructive" 
          });
          return;
        }
      }
      
      toast({ title: "Account created!", description: "Welcome to Data Plug STORE!" });
      navigate("/user-dashboard");
    }
  };

  if (pendingVerificationEmail) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-border">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <MailCheck className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="font-display">Verify your email</CardTitle>
            <CardDescription>
              We sent a verification link to <span className="font-medium text-foreground">{pendingVerificationEmail}</span>.
              Open it to activate your account, then sign in to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button className="w-full" variant="outline" onClick={handleResendVerification} disabled={resending}>
              {resending ? <><Loader2 className="h-4 w-4 animate-spin mr-1" />Sending...</> : "Resend verification email"}
            </Button>
            <Button asChild className="w-full" variant="hero">
              <Link to="/login">Go to sign in</Link>
            </Button>
            <button
              type="button"
              className="w-full text-center text-sm text-muted-foreground hover:text-foreground"
              onClick={() => setPendingVerificationEmail(null)}
            >
              Use a different email
            </button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-border">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Zap className="h-8 w-8 text-primary" />
            <span className="font-display text-2xl font-bold">
              DATA PLUG <span className="text-primary">STORE</span>
            </span>
          </div>
          <CardTitle className="font-display">Create Account</CardTitle>
          <CardDescription>Sign up to get started with Data Plug STORE</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignup} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Full Name</Label>
              <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="John Doe" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailProblem(null);
                }}
                placeholder="you@example.com"
                aria-invalid={emailProblem ? true : undefined}
                aria-describedby={emailProblem ? "email-problem" : undefined}
                required
              />
              <EmailProblemNotice
                id="email-problem"
                message={emailProblem}
                onUseSuggestion={(domain) => {
                  setEmail(applySuggestedDomain(email, domain));
                  setEmailProblem(null);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" variant="hero" className="w-full" disabled={loading}>
              {loading ? <><Loader2 className="h-4 w-4 animate-spin mr-1" />Creating account...</> : "Sign Up"}
            </Button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or continue with</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full flex items-center gap-2"
            onClick={handleGoogleSignup}
            disabled={googleLoading}
          >
            {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </Button>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account?{" "}
            <Link to="/login" className="text-primary hover:underline">Sign in</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default Signup;
