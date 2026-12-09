set -e
cd /home/user/bot-pinterest/video
node gen.cjs
IN=""; F=""
for i in 0 1 2 3 4 5 6 7; do
  IN="$IN -framerate 30 -loop 1 -t 2.5 -i s$i.png"
  F="$F[$i]scale=1080:1920,zoompan=z='1+0.0008*in':d=1:s=1080x1920:fps=30,setsar=1[v$i];"
done
F="$F[v0][v1]xfade=transition=fade:duration=0.3:offset=2.2[a1];"
P=a1; O=2.2
for i in 2 3 4 5 6 7; do
  O=$(echo "$O+2.2" | bc)
  F="$F[$P][v$i]xfade=transition=fade:duration=0.3:offset=$O[a$i];"
  P=a$i
done
F="$F[$P]format=yuv420p[out]"
ffmpeg -y -loglevel error $IN -filter_complex "$F" -map "[out]" -c:v libx264 -crf 20 -r 30 achadinhos-reels.mp4
ls -la achadinhos-reels.mp4
