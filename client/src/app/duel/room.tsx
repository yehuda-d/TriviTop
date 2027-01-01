import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { API_URL } from '@/api/http';
import { GoldButton } from '@/components/GoldButton';
import { TimeWarning } from '@/components/TimeWarning';
import { maybeAskForReview } from '@/review';
import { answerCue, outcomeCue, rewardCue, useCountdownCue, WARN_SECONDS } from '@/sound/cues';
import type { DuelAction } from '@/duel/types';
import { useDuel } from '@/duel/useDuel';
import { strings } from '@/strings/he';
import { shareInvite } from '@/share';
import { colors, fonts, radius } from '@/theme';

const errorText = (reason: string | null) => (reason && strings.duelErrors[reason]) || strings.errorGeneric;

export default function DuelRoom() {
  const p = useLocalSearchParams<{
    action: string; topicId?: string; reverse?: string; code?: string; topicName?: string; t?: string; notify?: string; notifyName?: string;
  }>();
  const action: DuelAction = p.action === 'join'
    ? { action: 'join', code: String(p.code || '') }
    : p.action === 'invite'
      ? { action: 'invite', topicId: Number(p.topicId), reverse: p.reverse === '1', ...(p.notify ? { notify: Number(p.notify) } : {}) }
      : { action: 'find', topicId: Number(p.topicId), reverse: p.reverse === '1' };
  // A new key per visit, so "rematch" (router.replace with the same params) starts a fresh duel.
  return <Room key={p.t ?? 'first'} action={action} topicName={p.topicName ?? ''} notifyName={p.notifyName ?? ''} />;
}

function Room({ action, topicName, notifyName }: { action: DuelAction; topicName: string; notifyName: string }) {
  const insets = useSafeAreaInsets();
  const d = useDuel(action);
  // Opened from an invite link on a cold start, the room is the only screen, so back() does nothing.
  const leave = () => (action.action === 'join' || !router.canGoBack() ? router.replace('/') : router.back());
  const pad = { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 };
  const revealNow = d.reveal && d.question && d.reveal.index === d.question.index ? d.reveal : null;
  const ticking = d.phase === 'question' && !revealNow && d.myAnswer === null;
  useCountdownCue(d.secondsLeft, ticking);
  useEffect(() => {
    if (revealNow) answerCue(d.myAnswer === null ? null : d.myAnswer === revealNow.correctAnswer);
  }, [revealNow?.index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!d.end) return;
    outcomeCue(d.end.outcome === 'win');
    if (d.end.diamondsEarned + d.end.coinsEarned > 0) rewardCue(d.end.outcome === 'win' ? 1300 : 600);
    if (d.end.outcome === 'win') maybeAskForReview();
  }, [d.end]);

  if (d.phase === 'connecting' || d.phase === 'searching') {
    return (
      <View style={[styles.center, pad]}>
        <ActivityIndicator color={colors.goldBorder} size="large" />
        <Text style={styles.big}>{d.phase === 'searching' ? strings.searching(topicName) : strings.loading}</Text>
        <GoldButton variant="outline" title={strings.cancel} onPress={leave} />
      </View>
    );
  }

  if (d.phase === 'waiting' && d.invite) {
    const url = `${API_URL}/invite/${d.invite.code}`;
    return (
      <View style={[styles.center, pad]}>
        <Text style={styles.big}>{`${d.invite.topic.icon} ${d.invite.topic.name}`}</Text>
        <Text style={styles.text}>{strings.waitingFriend}</Text>
        <ActivityIndicator color={colors.goldBorder} />
        {d.invite.notified !== undefined ? (
          <Text style={styles.text}>{d.invite.notified ? strings.pushSent(notifyName) : strings.pushNotSent(notifyName)}</Text>
        ) : null}
        <Text style={styles.code}>{strings.inviteCode(d.invite.code)}</Text>
        <GoldButton title={strings.shareInvite} onPress={() => shareInvite(strings.inviteMessage(url, d.invite!.topic.name), url)} />
        <Text style={styles.note}>{strings.inviteNote}</Text>
        <GoldButton variant="outline" title={strings.cancel} onPress={leave} />
      </View>
    );
  }

  if (d.phase === 'error' || d.phase === 'cancelled') {
    return (
      <View style={[styles.center, pad]}>
        <Text style={styles.big}>{errorText(d.reason)}</Text>
        <GoldButton title={strings.back} onPress={leave} />
      </View>
    );
  }

  if (d.phase === 'end' && d.end) {
    const e = d.end;
    return (
      <View style={[styles.center, pad]}>
        <Text style={styles.outcome}>{strings.duelOutcome[e.outcome]}</Text>
        {strings.duelReason[e.reason] ? <Text style={styles.text}>{strings.duelReason[e.reason]}</Text> : null}
        <Text style={styles.final}>{`${e.scores.you} : ${e.scores.opponent}`}</Text>
        <Text style={styles.rewards}>{strings.duelRewards(e.coinsEarned, e.diamondsEarned, e.pointsEarned)}</Text>
        <View style={styles.buttons}>
          {action.action !== 'join' ? (
            <GoldButton title={strings.rematch} onPress={() => router.replace({
              pathname: '/duel/room',
              params: { action: 'find', topicId: String(action.topicId), reverse: action.reverse ? '1' : '0', topicName, t: String(Date.now()) },
            })} />
          ) : null}
          {e.opponentId && d.start ? (
            <GoldButton variant="outline" title={strings.inviteAgain} onPress={() => router.replace({
              pathname: '/duel/room',
              params: {
                action: 'invite', topicId: String(d.start!.topic.id), reverse: d.start!.reverse ? '1' : '0', topicName: d.start!.topic.name,
                notify: String(e.opponentId), notifyName: d.start!.opponent.nickname, t: String(Date.now()),
              },
            })} />
          ) : null}
          <GoldButton variant="outline" title={action.action === 'join' ? strings.toHome : strings.back} onPress={leave} />
        </View>
      </View>
    );
  }

  // intro / question / reveal
  const s = d.start;
  const q = d.question;
  const rev = d.reveal && q && d.reveal.index === q.index ? d.reveal : null;
  const answerStyle = (a: string) => {
    if (!rev) return a === d.myAnswer ? styles.answerSelected : null;
    if (a === rev.correctAnswer) return styles.answerCorrect;
    if (a === d.myAnswer) return styles.answerWrong;
    return styles.answerDim;
  };
  const img = q?.question.imageUrl;

  return (
    <View style={styles.root}>
    <ScrollView contentContainerStyle={[styles.screen, pad]}>
      <View style={styles.players}>
        <Player name={s?.you.nickname} avatar={s?.you.avatar} score={d.scores.you} gain={rev?.you.points} />
        <Text style={styles.vs}>VS</Text>
        <Player name={s?.opponent.nickname} avatar={s?.opponent.avatar} score={d.scores.opponent} gain={rev?.opponent.points}
          mark={d.phase === 'question' && d.opponentAnswered ? strings.answeredMark : null} />
      </View>
      {s ? <Text style={styles.topic}>{`${s.topic.icon} ${s.topic.name}`}</Text> : null}
      {d.phase === 'intro' || !q ? (
        <View style={styles.center}><Text style={styles.big}>{strings.getReady}</Text></View>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.progress}>{`${q.index + 1}/${q.total}`}</Text>
            <View style={[styles.timer, d.secondsLeft <= 5 && styles.timerLow]}>
              <Text style={styles.timerText}>{rev ? '✓' : d.secondsLeft}</Text>
            </View>
          </View>
          {s?.reverse ? <Text style={styles.reverseBanner}>{strings.reverseBanner}</Text> : null}
          {img ? (
            <View style={styles.flagCard}>
              <Image source={{ uri: img.startsWith('/') ? `${API_URL}${img}` : img }} style={styles.flag} contentFit="contain" />
            </View>
          ) : null}
          <Text style={styles.question}>{q.question.text}</Text>
          <View style={styles.answers}>
            {q.question.answers.map(a => (
              <Pressable
                key={a}
                accessibilityRole="button"
                disabled={d.phase !== 'question' || d.myAnswer !== null}
                onPress={() => d.answer(a)}
                style={[styles.answer, answerStyle(a)]}
              >
                <Text style={styles.answerText}>{a}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
    <TimeWarning active={ticking && d.secondsLeft <= WARN_SECONDS} />
    </View>
  );
}

function Player({ name, avatar, score, gain, mark }: { name?: string; avatar?: string; score: number; gain?: number; mark?: string | null }) {
  return (
    <View style={styles.player}>
      <Text style={styles.avatar}>{avatar ?? '❔'}</Text>
      <Text style={styles.name} numberOfLines={1}>{name ?? ''}</Text>
      <Text style={styles.score}>{score}</Text>
      <Text style={styles.gain}>{gain ? `+${gain}` : mark ?? ' '}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { flexGrow: 1, paddingHorizontal: 18, gap: 14 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  big: { fontFamily: fonts.black, fontSize: 22, color: colors.goldLight, textAlign: 'center' },
  text: { fontFamily: fonts.bold, fontSize: 16, color: colors.white, textAlign: 'center' },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  code: { fontFamily: fonts.black, fontSize: 26, color: colors.white, letterSpacing: 3 },
  outcome: { fontFamily: fonts.black, fontSize: 32, color: colors.goldLight, textAlign: 'center' },
  final: { fontFamily: fonts.black, fontSize: 44, color: colors.white },
  rewards: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight, textAlign: 'center' },
  buttons: { alignSelf: 'stretch', gap: 10, marginTop: 12 },
  players: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  player: { flex: 1, alignItems: 'center', gap: 2 },
  avatar: { fontSize: 36 },
  name: { fontFamily: fonts.bold, fontSize: 14, color: colors.white, maxWidth: 130 },
  score: { fontFamily: fonts.black, fontSize: 24, color: colors.goldLight },
  gain: { fontFamily: fonts.bold, fontSize: 13, color: colors.success },
  vs: { fontFamily: fonts.black, fontSize: 22, color: colors.goldBorder },
  topic: { fontFamily: fonts.bold, fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progress: { fontFamily: fonts.bold, fontSize: 16, color: colors.textMuted },
  timer: {
    width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: colors.goldBorder, alignItems: 'center', justifyContent: 'center',
  },
  timerLow: { borderColor: colors.error },
  timerText: { fontFamily: fonts.black, fontSize: 20, color: colors.goldLight },
  reverseBanner: {
    fontFamily: fonts.black, fontSize: 18, color: colors.navy, textAlign: 'center', backgroundColor: colors.goldLight,
    borderRadius: radius.md, paddingVertical: 6, overflow: 'hidden',
  },
  flagCard: { backgroundColor: colors.white, borderRadius: radius.md, padding: 12, alignSelf: 'center' },
  flag: { width: 200, height: 125 },
  question: { fontFamily: fonts.black, fontSize: 22, color: colors.white, textAlign: 'center', lineHeight: 32 },
  answers: { gap: 10 },
  answer: {
    paddingVertical: 15, paddingHorizontal: 18, borderRadius: radius.md,
    borderWidth: 2, borderColor: 'rgba(251,191,36,0.35)', backgroundColor: 'rgba(30,58,138,0.55)',
  },
  answerText: { fontFamily: fonts.bold, fontSize: 18, color: colors.goldLight, textAlign: 'center' },
  answerSelected: { borderColor: colors.goldLight, backgroundColor: 'rgba(245,158,11,0.25)' },
  answerCorrect: { backgroundColor: 'rgba(34,197,94,0.35)', borderColor: colors.success },
  answerWrong: { backgroundColor: 'rgba(239,68,68,0.35)', borderColor: colors.error },
  answerDim: { opacity: 0.5 },
});
