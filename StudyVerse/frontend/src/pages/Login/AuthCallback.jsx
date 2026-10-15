import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../supabaseClient";

// An account is "registered" only if it was created through the
// registration form (which always stores a username). A Google-only
// account that Supabase auto-created has no username -> not registered.
async function isRegistered(user) {
  if (user.user_metadata?.username) return true;

  const { data } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", user.id)
    .maybeSingle();

  return !!data?.username;
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const ran = useRef(false); // React StrictMode runs effects twice

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const finish = async () => {
      // Waits for the OAuth / email-verification code exchange
      const { data, error } = await supabase.auth.getSession();
      const user = data?.session?.user;

      if (error || !user) {
        navigate("/", {
          replace: true,
          state: { authError: "Sign-in failed. Please try again." },
        });
        return;
      }

      if (await isRegistered(user)) {
        navigate("/home", { replace: true });
        return;
      }

      // Not registered: remove the auto-created record (best effort),
      // then ALWAYS sign out and block access.
      const { error: delError } = await supabase.rpc(
        "delete_unregistered_user"
      );
      if (delError) console.error("Cleanup failed:", delError);

      await supabase.auth.signOut();

      navigate("/", {
        replace: true,
        state: {
          authMode: "register",
          authError:
            "No account found for this Google email. Please create an account first using your name, username, email and password.",
        },
      });
    };

    finish();
  }, [navigate]);

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "sans-serif",
      }}
    >
      Signing you in…
    </div>
  );
}
