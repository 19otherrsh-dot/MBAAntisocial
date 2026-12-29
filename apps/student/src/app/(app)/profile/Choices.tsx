'use client';

import { useState } from 'react';
import { PURPOSES } from '@campus/core/alumni/purposes';
import { api } from '@campus/ui/client/api';
import { useButtonAction } from '@campus/ui/client/useButtonAction';
import { Switch } from '@campus/ui/Field';
import { useToast } from '@campus/ui/Toast';
import { useMe, type Me } from '@/lib/client/me';
import styles from '../app.module.css';
import { useSave } from './useSave';

interface ChoiceProps {
  title: string;
  about: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}

/** One yes or no that someone gives, with what it means. */
const Choice = ({ title, about, ...choice }: ChoiceProps) => (
  <section className={styles.settingsGroup}>
    <div>
      <h3 className={styles.settingsTitle}>{title}</h3>
      <p className={styles.settingsHint}>{about}</p>
    </div>
    <Switch {...choice} />
  </section>
);

/** Whether their name is on the standings. Off until they say so. */
export function OnTheStandings({ me }: { me: Me }) {
  const save = useSave();
  const [on, setOn] = useState(me.leaderboardOptIn);
  return (
    <Choice
      title="Visibility"
      about="Ranking is opt-in and stays that way. Nobody is listed without choosing to be."
      label="Show me on the standings"
      hint="Your name, picture, course, XP, karma and streak are shown to people at your college in the league, and on the karma and points boards, which other colleges can see too."
      checked={on}
      onChange={(leaderboardOptIn) => { setOn(leaderboardOptIn); void save.run({ leaderboardOptIn }); }}
    />
  );
}

export function CountMyUsage({ me }: { me: Me }) {
  const save = useSave();
  const [counted, setCounted] = useState(!me.analyticsOptOut);
  return (
    <Choice
      title="Help improve the app"
      about="Which screens and features get used, under a random code. Never your name, email, or anything you type."
      label="Count my usage"
      hint="Turn this off and nothing about your usage is sent to our analytics provider."
      checked={counted}
      onChange={(on) => { setCounted(on); void save.run({ analyticsOptOut: !on }); }}
    />
  );
}

export function UseTheAi({ me }: { me: Me }) {
  const { patch } = useMe();
  const toast = useToast();
  const allow = useButtonAction(async (allowed: boolean) => {
    await api.put('/api/me/ai', { allowed });
    patch({ aiAllowed: allowed });
    toast.success('Saved');
  });
  return (
    <Choice
      title="The AI"
      about={PURPOSES.ai.detail}
      label="Let me use the AI"
      hint="Off, nothing of yours is sent to it. Practising with seniors and classmates is not affected."
      checked={me.aiAllowed}
      onChange={(allowed) => void allow.run(allowed)}
    />
  );
}
