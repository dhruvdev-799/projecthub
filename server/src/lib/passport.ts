import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';

import env from 'config/env';
import User from 'models/users';
import { isTokenIssuedBeforePasswordChange } from 'utils/passwordReset';

export const jwtStrategy = new JwtStrategy(
  {
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: env.token.accessSecret,
  },
  (payload: { _id: string; iat?: number }, done) => {
    User.findOne({
      _id: payload._id,
    })
      .then((user) => {
        // Tokens issued before a password reset are no longer valid
        if (
          user &&
          !isTokenIssuedBeforePasswordChange(
            payload.iat,
            user.passwordChangedAt
          )
        ) {
          return done(null, user);
        }
        return done(null, false);
      })
      .catch((err) => done(err, false));
  }
);
