import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const honored = req.headers.get('sec-gpc') === '1';
  return NextResponse.json({ honored });
}
