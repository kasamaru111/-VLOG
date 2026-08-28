"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Photo = {
  id: number;
  image_url: string;
  created_at: string;
  user_id: string;
  username: string;
};

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(true);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
useEffect(() => {
  if (!supabase) {
    setIsLoading(false);
    return;
  }

  let mounted = true;
  const client = supabase;

  const checkSession = async () => {
    try {
      const { data, error } = await client.auth.getSession();

      if (error) {
        console.error("セッション取得エラー:", error);
      }

      if (mounted) {
        setUser(data?.session?.user ?? null);
        setIsLoading(false);
      }
    } catch (error) {
      console.error("認証確認エラー:", error);

      if (mounted) {
        setUser(null);
        setIsLoading(false);
      }
    }
  };

  checkSession();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (mounted) {
      setUser(session?.user ?? null);
      setIsLoading(false);
    }
  });

  return () => {
    mounted = false;
    subscription.unsubscribe();
  };
}, []);
 useEffect(() => {
  if (!supabase || !user) {
    return;
  }

  const client = supabase;

  const loadPhotos = async () => {
    const { data: postsData, error: postsError } = await client
      .from("posts")
      .select("id, image_url, created_at, user_id")
      .order("created_at", { ascending: false });

    if (postsError) {
      setError(postsError.message);
      return;
    }

    if (!postsData || postsData.length === 0) {
      setPhotos([]);
      return;
    }

    const userIds = [...new Set(postsData.map((p) => p.user_id))];

    const { data: profilesData, error: profilesError } = await client
      .from("profiles")
      .select("id, username")
      .in("id", userIds);

    if (profilesError) {
      setError(profilesError.message);
      return;
    }

    const profileMap = new Map(
      (profilesData ?? []).map((p) => [p.id, p.username])
    );

    setPhotos(
      postsData.map((p) => ({
        id: p.id,
        image_url: p.image_url,
        created_at: p.created_at,
        user_id: p.user_id,
        username: profileMap.get(p.user_id) ?? "ユーザー",
      }))
    );
  };

  loadPhotos();
}, [user]);
  useEffect(() => {
  if (!supabase || !user) {
    return;
  }

  const client = supabase;

  Promise.all([
    client
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .maybeSingle(),

    client
      .from("posts")
      .select("id, image_url, created_at, user_id")
      .order("created_at", { ascending: false }),
  ]).then(async ([profileResult, postsResult]) => {
    if (profileResult.data) {
      setUsername(profileResult.data.username);
    }

    if (postsResult.data) {
      const userIds = [
        ...new Set(postsResult.data.map((p) => p.user_id)),
      ];

      const { data: profiles } = await client
        .from("profiles")
        .select("id, username")
        .in("id", userIds);

      const profileMap = new Map(
        (profiles ?? []).map((p) => [p.id, p.username])
      );

     setPhotos(
  postsResult.data.map((p) => ({
    id: p.id,
    image_url: p.image_url,
    created_at: p.created_at,
    user_id: p.user_id,
    username: profileMap.get(p.user_id) ?? "ユーザー",
  }))
);
    }
  });
}, [user]);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setIsSubmitting(true);
    setError("");
    setMessage("");
    const result = isSignUp
      ? await supabase.auth.signUp({ email, password, options: { data: { username: username.trim() } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) setError(result.error.message);
    else if (isSignUp && !result.data.session) setMessage("確認メールを送信しました。メール内のリンクを開いてからログインしてください。");
    setIsSubmitting(false);
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fileInput = form.elements.namedItem("photo") as HTMLInputElement;
    const file = fileInput.files?.[0];
    if (!supabase || !user || !file) {
      setError("投稿する写真を選択してください。");
      return;
    }
    setIsSubmitting(true);
    setError("");
    const path = `${user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const upload = await supabase.storage.from("posts").upload(path, file, { contentType: file.type });
    if (upload.error) {
      setError(upload.error.message);
      setIsSubmitting(false);
      return;
    }
    const { data: publicUrl } = supabase.storage.from("posts").getPublicUrl(path);
   console.log("投稿ユーザーID:", user?.id);
   
    const insert = await supabase.from("posts").insert({ user_id: user.id, 
     image_url: publicUrl.publicUrl }).select("id, image_url, created_at, user_id").single();
   if (insert.error) {
  setError(insert.error.message);
} else if (insert.data) {
  const newPhoto: Photo = {
    id: insert.data.id,
    image_url: insert.data.image_url,
    created_at: insert.data.created_at,
    user_id: insert.data.user_id,
    username: username || "ユーザー",
  };

  setPhotos((current) => [newPhoto, ...current]);

  form.reset();
}
    setIsSubmitting(false);
  }

  async function handleLogout() {
    await supabase?.auth.signOut();
    setMessage("");
  }

  if (isLoading) return <main className="min-h-screen bg-white px-5 py-12 text-center text-gray-500">読み込み中...</main>;

  if (!user) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-white px-5 py-8">
        style={{ colorScheme: "light" }}
>
        <div className="w-full max-w-sm text-center">
          <h1 className="text-4xl font-bold">Pon!</h1>
          <p className="mt-3 text-gray-500">今日を写真で残そう。</p>
          {!supabase && <p className="mt-4 text-sm text-red-600">Supabaseの環境変数が設定されていません。.env.localを確認してください。</p>}
          <form onSubmit={handleAuth} className="mt-10 text-left">
            {isSignUp && <input required type="text" placeholder="ユーザー名" value={username} onChange={(event) => setUsername(event.target.value)} className="mb-3 w-full rounded-xl border border-gray-300 px-4 py-4" maxLength={30} />}
            <input required type="email" placeholder="メールアドレス" value={email} onChange={(event) => setEmail(event.target.value)} className="mb-3 w-full rounded-xl border border-gray-300 px-4 py-4" />
            <input required type="password" placeholder="パスワード（6文字以上）" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} className="w-full rounded-xl border border-gray-300 px-4 py-4" />
            <button disabled={isSubmitting} className="mt-4 w-full rounded-xl bg-black py-4 font-bold text-white disabled:opacity-50">{isSubmitting ? "処理中..." : isSignUp ? "新規登録" : "ログイン"}</button>
          </form>
          <button onClick={() => { setIsSignUp(!isSignUp); setError(""); setMessage(""); }} className="mt-5 text-sm text-gray-500 underline">{isSignUp ? "すでにアカウントをお持ちの方はこちら" : "新規登録はこちら"}</button>
          {message && <p className="mt-4 text-sm text-green-700">{message}</p>}
          {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
          <p className="mt-6 text-sm text-gray-400">写真を通してみんなとつながろう</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 px-5 py-8">
      style={{ colorScheme: "light" }}
>
      <div className="mx-auto max-w-md">
        <div className="flex items-start justify-between gap-4">
          <div><h1 className="text-3xl font-bold">Pon!</h1><p className="mt-2 text-gray-500">こんにちは、{username || "ユーザー"}さん！</p></div>
          <button onClick={handleLogout} className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">ログアウト</button>
        </div>
        <div className="mt-8 rounded-2xl bg-white p-6 shadow">
          <h2 className="text-xl font-bold">今日の写真</h2>
          <form onSubmit={handleUpload} className="mt-5">
            <input required name="photo" type="file" accept="image/*" className="block w-full text-sm text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-black file:px-4 file:py-3 file:font-bold file:text-white" />
            <button disabled={isSubmitting} className="mt-4 w-full rounded-xl bg-black py-4 font-bold text-white disabled:opacity-50">{isSubmitting ? "投稿中..." : "写真を投稿する"}</button>
          </form>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        </div>
        
 {photos.length > 0 && (
  <section className="mt-8">
    <h2 className="text-xl font-bold">みんなの投稿</h2>

    <div className="mb-2 text-lg font-bold">
      {photos.map((photo) => (
        <article
          key={photo.id}
          className="overflow-hidden rounded-xl border bg-white mb-6"
        >
          <div className="p-4">
            <p className="mb-2 text-lg font-bold">
              {photo.username}
            </p>

            <img
              src={photo.image_url}
              alt="投稿した写真"
              width={600}
              height={600}
              className="w-full rounded-xl"
            />
          </div>
        </article>
      ))}
    </div>
  </section>
)}
</div>
</main>
  return (
    <>
      <main className="min-h-screen bg-gray-50 px-5 py-8">
        <div className="mx-auto max-w-md">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold">Pon!</h1>
              <p className="mt-2 text-gray-500">
                こんにちは、{username || "ユーザー"}さん！
              </p>
            </div>

            <button
              onClick={handleLogout}
              className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black"
            >
              ログアウト
            </button>
          </div>

          <div className="mt-8 rounded-2xl bg-white p-6 shadow">
            <h2 className="text-xl font-bold text-black">今日の写真</h2>

            <form onSubmit={handleUpload} className="mt-5">
              <input
                required
                name="photo"
                type="file"
                accept="image/*"
                className="block w-full text-sm text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-black file:px-4 file:py-3 file:font-bold file:text-white"
              />

              <button
                disabled={isSubmitting}
                className="mt-4 w-full rounded-xl bg-black py-4 font-bold text-white disabled:opacity-50"
              >
                {isSubmitting ? "投稿中..." : "写真を投稿する"}
              </button>
            </form>

            {error && (
              <p className="mt-3 text-sm text-red-600">{error}</p>
            )}
          </div>

          {photos.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-black">みんなの投稿</h2>

              <div className="mb-2 text-lg font-bold">
                {photos.map((photo) => (
                  <article
                    key={photo.id}
                    className="mb-6 overflow-hidden rounded-xl border bg-white"
                  >
                    <div className="p-4">
                      <p className="mb-2 text-lg font-bold text-black">
                        {photo.username}
                      </p>

                      <img
                        src={photo.image_url}
                        alt="投稿した写真"
                        width={600}
                        height={600}
                        className="w-full rounded-xl"
                      />
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      </main>

      <style jsx global>{`
        :root {
          color-scheme: light;
        }

        html,
        body {
          background: #ffffff;
          color: #111111;
        }

        input,
        button {
          color-scheme: light;
        }

        input {
          background-color: #ffffff;
          color: #111111;
        }

        input::placeholder {
          color: #9ca3af;
        }
      `}</style>
    </>
  );
}
